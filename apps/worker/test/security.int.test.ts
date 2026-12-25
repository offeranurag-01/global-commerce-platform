/** A55 hourly threat check (S27, 15 Dec 2026). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, recordSecurityEvent, ipHash } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB };
let db: pg.Pool;
const run = (code: string) => processJob(db, env, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('A55 defensive security (T: S27 threat watch)', () => {
  it('runs hourly and keeps IPs only as a keyed hash', async () => {
    expect((await db.query(`SELECT schedule FROM agent_definitions WHERE code='A55'`)).rows[0].schedule).toBe('15 * * * *');
    const h = ipHash('203.0.113.9', { APP_ENCRYPTION_KEY: 'k' } as never);
    expect(h).toMatch(/^[0-9a-f]{16}$/);
    expect(h).not.toContain('203');
    expect(ipHash('::ffff:203.0.113.9', { APP_ENCRYPTION_KEY: 'k' } as never)).toBe(h);
  });

  it('marks a click burst from one source as bot clicks, leaves a normal shopper alone, and tells the owner once', async () => {
    const prod = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance, is_synthetic) VALUES ('sec-p','Sec P','physical','active','{}',true) RETURNING id`)).rows[0].id;
    const offer = (await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id, is_synthetic)
      VALUES ($1,'affiliate','US','USD',10,'active','Test','sec1',true) RETURNING id`, [prod])).rows[0].id;
    for (let i = 0; i < 25; i++) await db.query(`INSERT INTO affiliate_clicks (offer_id, sub_id, ip_hash, clicked_at) VALUES ($1,$2,'burstsource00001', date_trunc('hour', now()) + make_interval(secs => $3))`, [offer, `b${i}`, i]);
    for (let i = 0; i < 3; i++) await db.query(`INSERT INTO affiliate_clicks (offer_id, sub_id, ip_hash) VALUES ($1,$2,'shopper000000001')`, [offer, `s${i}`]);
    await recordSecurityEvent(db, { kind: 'probe', ipHash: 'scanner000000001', path: '/.env' });
    const r = await run('A55');
    expect(r.status ?? 'succeeded').not.toBe('failed');
    const out = (await db.query(`SELECT summary output FROM agent_runs WHERE agent_code='A55' ORDER BY started_at DESC LIMIT 1`)).rows[0].output;
    expect(out.burst_clicks_excluded).toBe(25);
    expect(out.burst_sources).toBe(1);
    expect(out.probes_24h).toBe(1);
    expect(Number((await db.query(`SELECT count(*) n FROM affiliate_clicks WHERE ip_hash='burstsource00001' AND is_bot`)).rows[0].n)).toBe(25);
    expect(Number((await db.query(`SELECT count(*) n FROM affiliate_clicks WHERE ip_hash='shopper000000001' AND is_bot`)).rows[0].n)).toBe(0);
    await run('A55');
    expect(Number((await db.query(`SELECT count(*) n FROM owner_actions WHERE dedupe_key LIKE 'security:click-burst:%'`)).rows[0].n)).toBe(1);
    // One scanner probe is routine noise: reported in the output, not escalated.
    expect(Number((await db.query(`SELECT count(*) n FROM owner_actions WHERE dedupe_key LIKE 'security:scanning:%'`)).rows[0].n)).toBe(0);
  });

  it('escalates sign-in lockouts as critical', async () => {
    await recordSecurityEvent(db, { kind: 'login_locked', ipHash: 'x', path: '/auth/login' });
    await run('A55');
    const a = (await db.query(`SELECT urgency FROM owner_actions WHERE dedupe_key LIKE 'security:bruteforce:%'`)).rows;
    expect(a).toEqual([{ urgency: 'critical' }]);
  });
});
