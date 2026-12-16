/**
 * Integration tests against real PostgreSQL + Redis.
 * Requires TEST_DATABASE_URL (a throwaway database) and REDIS_URL.
 * Covers AC2-style DB truth, AC9 (50k products), AC10, AC15-AC19, AC20, AC27.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { Queue, Job } from 'bullmq';
import { migrate, seed, financeSummary, catalogueCounts } from '@gacp/db';
import { start, processJob, QUEUE, refreshAgentStates } from '../src/orchestrator.js';
import { HANDLERS } from '../src/handlers/index.js';
import { flagsFromEnv, AGENTS } from '@gacp/core';

const DB = process.env.TEST_DATABASE_URL!;
const REDIS = process.env.REDIS_URL ?? 'redis://localhost:6379/15';
const env = { DATABASE_URL: DB, REDIS_URL: REDIS, BACKUP_DIR: '/tmp/gacp-test-backups', BACKUP_RESTORE_TEST: 'always', CONTROL_INTERVAL_MS: '600000' };
let db: pg.Pool;
const conn = () => { const u = new URL(REDIS); return { host: u.hostname, port: Number(u.port || 6379), db: Number(u.pathname.slice(1) || 0) }; };

async function runAgent(code: string) {
  const queue = new Queue(QUEUE, { connection: conn() });
  const job = await queue.add(code, { agentCode: code, trigger: 'manual' }, { attempts: 1 });
  const fresh = (await Job.fromId(queue, job.id!))!;
  try { return await processJob(db, env, fresh as never); } finally { await queue.close(); }
}

beforeAll(async () => {
  if (!DB) throw new Error('TEST_DATABASE_URL required');
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  const q = new Queue(QUEUE, { connection: conn() }); await q.obliterate({ force: true }); await q.close();
  await migrate(db);
  await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('agents and scheduling', () => {
  it('registers 61 agents; unimplemented ones are honestly disabled, not faked', async () => {
    await refreshAgentStates(db, env, flagsFromEnv(env));
    const r = await db.query(`SELECT code, state, unmet_requirements FROM agent_definitions ORDER BY code`);
    expect(r.rowCount).toBe(61);
    for (const row of r.rows) {
      if (!HANDLERS[row.code]) {
        expect(row.state).toBe('disabled');
        expect(row.unmet_requirements[0]).toBe('handler not implemented yet');
      } else expect(['scheduled', 'idle', 'waiting_dependency']).toContain(row.state);
    }
  });

  it('does not duplicate schedules across restarts (S29.3, AC17)', async () => {
    const a = await start({ db, env }); await a.stop();
    const b = await start({ db, env }); 
    const scheds = await b.queue.getJobSchedulers(0, -1);
    await b.stop();
    const keys = scheds.map((s) => s.key);
    expect(new Set(keys).size).toBe(keys.length);
    expect(keys.length).toBe(Object.keys(HANDLERS).filter((c) => AGENTS.find((d) => d.code === c)?.schedule !== 'event').length);
    const owner = scheds.find((s) => s.key === 'agent:A60')!;
    expect(owner.tz).toBe('Asia/Kolkata');
  });
});

describe('agent runs do real work against the database', () => {
  it('A52 health checks DB and Redis', async () => {
    const r: any = await runAgent('A52');
    expect(r.checks.database.ok).toBe(true);
    expect(r.checks.redis.ok).toBe(true);
  });

  it('A54 backup creates a dump and a restore test passes (AC28)', async () => {
    const r: any = await runAgent('A54');
    expect(r.sizeBytes).toBeGreaterThan(1000);
    expect(r.restoreTest.ok).toBe(true);
    const oa = await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key='backup:offsite-missing'`);
    expect(oa.rowCount).toBe(1); // owner action filed once, honestly
  });

  it('A60 produces a daily report from recorded data only', async () => {
    const r: any = await runAgent('A60');
    const rep = await db.query(`SELECT report FROM financial_reports WHERE period='daily' AND period_start=$1`, [r.reportDate]);
    expect(rep.rowCount).toBe(1);
    expect(rep.rows[0].report.aiAgents.totalAgents).toBe(61);
    expect(rep.rows[0].report.ownerActions.outstanding).toBeGreaterThan(0);
  });

  it('A60 watchdog re-runs an agent whose last run failed, once a day', async () => {
    await db.query(`INSERT INTO agent_runs (agent_code, trigger, status, attempt, started_at, finished_at, error) VALUES ('A58','schedule','failed',1, now(), now(), 'boom')`);
    const r: any = await runAgent('A60');
    expect(r.rerun).toContain('A58');
    expect(r.emailed).toMatch(/no recipient|skipped/);
    expect((await db.query(`SELECT count(*)::int n FROM agent_tasks WHERE agent_code='A58' AND dedupe_key LIKE 'a60-rerun-A58-%'`)).rows[0].n).toBe(1);
    await runAgent('A60');
    expect((await db.query(`SELECT count(*)::int n FROM agent_tasks WHERE agent_code='A58' AND dedupe_key LIKE 'a60-rerun-A58-%'`)).rows[0].n).toBe(1);
  });

  it('emergency pause stops agents except health (S21.4)', async () => {
    await db.query(`UPDATE system_settings SET value='true' WHERE key='emergency_pause'`);
    expect(await runAgent('A58')).toEqual({ skipped: 'emergency pause active' });
    expect((await runAgent('A52') as any).checks).toBeDefined();
    await db.query(`UPDATE system_settings SET value='false' WHERE key='emergency_pause'`);
  });

  it('agents with unmet dependencies are skipped, not faked (A39 ads, budget 0)', async () => {
    // A39 has a handler but PAID_ADVERTISING_ENABLED and the Meta ad keys are not set → skipped with the reason, nothing spent
    const r: any = await runAgent('A39');
    expect(r.skipped).toMatch(/PAID_ADVERTISING_ENABLED/);
  });

  it('failure is recorded, escalated, and retry succeeds (AC18)', async () => {
    const bad = { ...env, DATABASE_URL: 'postgres://nobody:x@127.0.0.1:1/none' };
    const queue = new Queue(QUEUE, { connection: conn() });
    const job = await queue.add('A54', { agentCode: 'A54', trigger: 'manual' }, { attempts: 1 });
    await expect(processJob(db, bad, (await Job.fromId(queue, job.id!)) as never)).rejects.toThrow();
    await queue.close();
    const st = await db.query(`SELECT state FROM agent_definitions WHERE code='A54'`);
    expect(st.rows[0].state).toBe('failed');
    expect((await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key LIKE 'agent-failed:A54:%'`)).rowCount).toBe(1);
    await runAgent('A54');
    expect((await db.query(`SELECT state FROM agent_definitions WHERE code='A54'`)).rows[0].state).toBe('scheduled');
  });
});

describe('catalogue at scale (AC9, AC10, AC8) — synthetic, labelled test data', () => {
  it('stores 50,000 products, searches fast, and re-import does not duplicate', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    await db.query(`
      INSERT INTO products (slug, title, product_type, category_id, description, is_synthetic, canonical_key)
      SELECT 'synthetic-' || g, 'SYNTHETIC TEST Laptop model ' || g || CASE WHEN g % 7 = 0 THEN ' video editing' ELSE '' END,
             'physical', $1, 'Synthetic load-test record ' || g, true, 'synthetic:' || g
        FROM generate_series(1, 50000) g`, [cat]);
    await db.query(`
      INSERT INTO offers (product_id, model, country_code, currency_code, price, source_merchant, source_product_id, is_synthetic, status, availability)
      SELECT id, 'affiliate', 'US', 'USD', 500 + (random()*500)::int, 'synthetic-feed', slug, true, 'active', 'in_stock' FROM products WHERE is_synthetic`);
    await db.query('ANALYZE products');
    const t = Date.now();
    const s = await db.query(`SELECT id FROM products WHERE search_tsv @@ plainto_tsquery('simple', 'laptop video editing') LIMIT 24`);
    const ms = Date.now() - t;
    expect(s.rowCount).toBe(24);
    expect(ms).toBeLessThan(500);
    // Re-import same source rows: upsert on (source_merchant, source_product_id, country_code)
    const before = Number((await db.query(`SELECT count(*) c FROM offers`)).rows[0].c);
    await db.query(`
      INSERT INTO offers (product_id, model, country_code, currency_code, price, source_merchant, source_product_id, is_synthetic)
      SELECT id, 'affiliate', 'US', 'USD', 499, 'synthetic-feed', slug, true FROM products WHERE is_synthetic
      ON CONFLICT (source_merchant, source_product_id, country_code) DO UPDATE SET price = EXCLUDED.price, price_observed_at = now()`);
    const after = Number((await db.query(`SELECT count(*) c FROM offers`)).rows[0].c);
    expect(after).toBe(before);
    // Synthetic rows never appear in business counts (HR.8)
    const counts = await catalogueCounts(db);
    expect(counts.unique_products).toBe(0);
    expect(counts.synthetic_products_excluded).toBe(50000);
  });
});

describe('finance separation (AC27, S23.2/S23.3)', () => {
  it('pending commissions are not operating profit; GMV is not revenue', async () => {
    const prog = (await db.query(`SELECT id FROM affiliate_programmes LIMIT 1`)).rows[0].id;
    await db.query(`INSERT INTO commissions (programme_id, network_transaction_id, status, amount, currency_code, sale_amount, event_at) VALUES
      ($1,'t1','pending',10,'USD',250,now()), ($1,'t2','approved',4,'USD',100,now()), ($1,'t3','reversed',3,'USD',75,now())`, [prog]);
    await db.query(`INSERT INTO business_expenses (category, amount, currency_code, incurred_on) VALUES ('hosting', 1, 'USD', current_date)`);
    const f = await financeSummary(db, { from: new Date(Date.now() - 86400000), to: new Date(Date.now() + 86400000) });
    expect(f.commissionsPending.USD).toBe(10);
    expect(f.commissionsApproved.USD).toBe(4);
    expect(f.operatingProfit.USD).toBe(3); // 4 approved − 1 expense; pending 10 and GMV 425 excluded
  });
});
