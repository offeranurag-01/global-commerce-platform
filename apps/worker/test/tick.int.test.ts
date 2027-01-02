/**
 * Tick mode (shared hosting, no Redis): agents run from a cron-triggered call.
 * Requires TEST_DATABASE_URL. Covers AC15 (schedules run independently), AC17 (no duplicate runs
 * after restarts/overlapping calls), AC18 (retry then escalate), S21.4 (emergency pause).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { runTick } from '../src/tick.js';
import { HANDLERS } from '../src/handlers/index.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, BACKUP_MODE: 'external' };
let db: pg.Pool;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db);
  await seed(db);
});
afterAll(async () => { await db?.end(); });

const runs = async (code?: string) =>
  (await db.query(`SELECT count(*)::int AS n FROM agent_runs WHERE status IN ('succeeded','failed') ${code ? 'AND agent_code=$1' : ''}`, code ? [code] : [])).rows[0].n as number;

// One clock for the first two ticks, so they never straddle a cron boundary (e.g. A52's 15-minute mark).
const T0 = new Date();

describe('tick mode', () => {
  it('first tick runs every implemented scheduled agent that has no unmet dependency, without Redis', async () => {
    const r = await runTick(db, env, { budgetMs: 60_000, now: T0 });
    expect(r.skipped).toBeUndefined();
    expect(r.ran.length).toBeGreaterThan(5);
    expect(r.ran.every((x) => HANDLERS[x.agent])).toBe(true);
    const a52 = r.ran.find((x) => x.agent === 'A52');
    expect(a52?.ok).toBe(true);
    expect(r.ran[0].agent).toBe('A52'); // health first
  });

  it('a second tick in the same cron window runs nothing again (no duplicates)', async () => {
    const before = await runs();
    const r = await runTick(db, env, { budgetMs: 60_000, now: T0 });
    expect(r.ran.filter((x) => x.trigger === 'schedule')).toEqual([]);
    expect(await runs()).toBeLessThanOrEqual(before + r.ran.length); // only tasks other agents handed over (e.g. A07 → A30), never a repeat of a scheduled run
  });

  it('overlapping ticks: only one holds the lock', async () => {
    const [a, b] = await Promise.all([runTick(db, env), runTick(db, env)]);
    expect([a.skipped, b.skipped].filter(Boolean)).toEqual(['another tick is running']);
  });

  it('runs an agent again once its next cron occurrence passes', async () => {
    const before = await runs('A52');
    const r = await runTick(db, env, { now: new Date(Date.now() + 16 * 60_000) }); // A52 is every 15 min (23 Dec grid)
    expect(r.ran.some((x) => x.agent === 'A52' && x.trigger === 'schedule')).toBe(true);
    expect(await runs('A52')).toBe(before + 1);
  });

  it('processes dashboard run-now requests', async () => {
    await db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, payload, status) VALUES ('A58','owner','run_now','{}','queued')`);
    const r = await runTick(db, env);
    expect(r.ran).toContainEqual(expect.objectContaining({ agent: 'A58', trigger: 'manual', ok: true }));
    const t = await db.query(`SELECT status FROM agent_tasks WHERE agent_code='A58' AND kind='run_now'`);
    expect(t.rows[0].status).toBe('done');
  });

  it('A54 in external mode files an owner action when no verified backup exists, and is satisfied by a recent one', async () => {
    const oa = await db.query(`SELECT title FROM owner_actions WHERE dedupe_key LIKE 'backup:external:%'`);
    expect(oa.rows[0]?.title).toBe('No verified backup yet');
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('last_external_backup', $1)
                    ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ at: new Date().toISOString(), tables: 80, sizeBytes: 1000 })]);
    await db.query(`INSERT INTO agent_tasks (agent_code, created_by, kind, payload, status) VALUES ('A54','owner','run_now','{}','queued')`);
    await runTick(db, env);
    const last = await db.query(`SELECT summary FROM agent_runs WHERE agent_code='A54' ORDER BY started_at DESC LIMIT 1`);
    expect(last.rows[0].summary.ok).toBe(true);
  });

  it('a failed scheduled run is retried on a later tick after backoff, and stops at the attempt limit (AC18)', async () => {
    const fail = () => db.query(`INSERT INTO agent_runs (agent_code, trigger, status, started_at, finished_at, error)
      VALUES ('A58','schedule','failed', now(), now() - interval '2 hours', 'simulated test failure')`);
    await fail();
    const r = await runTick(db, env);
    expect(r.ran).toContainEqual(expect.objectContaining({ agent: 'A58', trigger: 'retry', ok: true }));
    // Now exhaust the attempt limit: no further retries
    for (let i = 0; i < 5; i++) await fail();
    const r2 = await runTick(db, env);
    expect(r2.ran.some((x) => x.agent === 'A58' && x.trigger === 'retry')).toBe(false);
  });

  it('records a pause of over 30 minutes between ticks for the daily report (owner: agents 24x7)', async () => {
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('last_tick', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ at: new Date(Date.now() - 2 * 3600_000).toISOString() })]);
    const r = await runTick(db, env as any, { budgetMs: 5_000 });
    expect(r.gapMinutes).toBeGreaterThanOrEqual(119);
    const gaps = (await db.query(`SELECT value FROM system_settings WHERE key='tick_gaps'`)).rows[0].value;
    expect(gaps.at(-1).minutes).toBeGreaterThanOrEqual(119);
  });

  it('emergency pause: only health monitoring runs', async () => {
    await db.query(`UPDATE system_settings SET value='true' WHERE key='emergency_pause'`);
    const r = await runTick(db, env, { now: new Date(Date.now() + 3 * 86_400_000) });
    expect(r.ran.map((x) => x.agent)).toEqual(['A52']);
    await db.query(`UPDATE system_settings SET value='false' WHERE key='emergency_pause'`);
  });
});
