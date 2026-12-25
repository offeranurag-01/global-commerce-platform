/** A17 Admitad auto-join and A38 referral vouchers (owner decisions 15 Dec 2026). Stubbed Admitad API. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB, DISCOVERY_MARKET: 'US', ADMITAD_CLIENT_ID: 'cid', ADMITAD_CLIENT_SECRET: 'sec', ADMITAD_WEBSITE_ID: '3035485', AUTO_APPLY_DAILY_MAX: '2' };
let db: pg.Pool;
const run = (code: string, e = env) => processJob(db, e, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const out = (r: any) => r.result ?? r;
const attached: string[] = []; let grantManage = false;
const social = (enabled: boolean) => [{ name: 'Social networks', enabled }, { name: 'Contextual advertising', enabled: false }];

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const u = new URL(String(input));
    const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
    if (u.pathname === '/token/') {
      const scope = new URLSearchParams(String(init?.body)).get('scope') ?? '';
      if (scope.includes('manage_advcampaigns')) return grantManage ? json({ access_token: 'w', scope: 'manage_advcampaigns' }) : json({ error: 'invalid_scope' }, 400);
      return json({ access_token: 'r', scope });
    }
    if (u.pathname === '/advcampaigns/website/3035485/') return json({ results: [
      { id: 1, name: 'Joined Shop', connected: true, connection_status: 'active', status: 'active', regions: [{ region: 'US' }], traffics: social(true) },
      { id: 2, name: 'US Fashion Store', connected: false, status: 'active', regions: [{ region: 'US' }], traffics: social(true) },
      { id: 3, name: 'No Social Deals', connected: false, status: 'active', regions: [{ region: 'US' }], traffics: social(false) },
      { id: 4, name: 'RU Only', connected: false, status: 'active', regions: [{ region: 'RU' }], traffics: social(true) },
      { id: 5, name: 'World Gadgets', connected: false, status: 'active', regions: [{ region: '00' }], traffics: social(true) },
      { id: 6, name: 'Unknown Rules', connected: false, status: 'active', regions: [{ region: 'US' }] },
      { id: 7, name: 'Travel Co', connected: false, status: 'active', regions: [{ region: 'US' }], traffics: social(true) }] });
    const m = u.pathname.match(/^\/advcampaigns\/(\d+)\/attach\/3035485\/$/);
    if (m && init?.method === 'POST') { expect((init.headers as any).Authorization).toBe('Bearer w'); attached.push(m[1]!); return json({ success: 'OK' }); }
    return json({}, 404);
  });
});
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

describe('A17 Admitad auto-join', () => {
  it('asks the owner for the scope instead of failing silently', async () => {
    const r = out(await run('A17'));
    expect(r).toMatchObject({ applied: 0, blocked: 'manage_advcampaigns scope not granted' });
    expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE title LIKE 'Admitad API app cannot join%'`)).rows[0].n).toBe(1);
  });
  it('joins at most the daily limit, only US/worldwide programmes that allow social traffic', async () => {
    grantManage = true;
    const r = out(await run('A17'));
    expect(r.applied).toBe(2);
    expect(attached.sort()).toEqual(['2', '5']); // retail-looking names first; Travel Co waits for tomorrow
    expect(r.skipped).toMatchObject({ 'already applied': 1, 'forbids social-network traffic': 1, 'not for US': 1, 'traffic rules not published': 1 });
    expect(out(await run('A17')).reason).toMatch(/daily limit 2/);
    expect(out(await run('A17', { ...env, AUTOMATIC_APPLICATIONS_ENABLED: 'false' })).skipped).toBeTruthy();
  });
});

describe('A38 referral vouchers', () => {
  it('issues a capped voucher 30 days after a paid, unrefunded order and voids refunded ones', async () => {
    await db.query(`INSERT INTO referral_codes (code, email) VALUES ('REFCODE1','ref@example.com')`);
    const mk = async (status: string, days: number, subtotal: number) => (await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, status, idempotency_key, paid_at, referral_code)
      VALUES ('f@example.com','US','USD',$2,$2,$1,md5(random()::text), now() - make_interval(days => $3),'REFCODE1') RETURNING id`, [status, subtotal, days])).rows[0].id;
    const due = await mk('delivered', 31, 80); const early = await mk('shipped', 10, 80); const refunded = await mk('refunded', 40, 80); const big = await mk('fulfilment_pending', 31, 400);
    for (const id of [due, early, refunded, big]) await db.query(`INSERT INTO referral_rewards (order_id, code, referrer_email) VALUES ($1,'REFCODE1','ref@example.com')`, [id]);
    const r = out(await run('A38'));
    expect(r).toMatchObject({ issued: 2, voided: 1, waiting: 1 });
    const v = (await db.query(`SELECT amount::float amount, status, email FROM vouchers ORDER BY amount`)).rows;
    expect(v).toEqual([{ amount: 4, status: 'active', email: 'ref@example.com' }, { amount: 5, status: 'active', email: 'ref@example.com' }]);
    expect(out(await run('A38')).issued).toBe(0); // idempotent
  });
});

describe('A38 affiliate commissions (owner 24 Dec 2026)', () => {
  it('reports commissions that became due, and pays nothing', async () => {
    const a = (await db.query(`INSERT INTO affiliate_accounts (code, stats_token, name, email, terms_version) VALUES ('AFFTEST2','t','A','a@aff.test','x') RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO affiliate_sales (affiliate_id, source, reference, item, sale_amount, commission, currency_code, received_at) VALUES
      ($1,'whatsapp','r-old','Bonsai',880,44,'INR', now() - interval '31 days'), ($1,'whatsapp','r-new','Bonsai',880,44,'INR', now())`, [a]);
    expect(out(await run('A38')).affiliateSales).toEqual({ voided: 0, due: 1, dueOpen: 1 });
    expect((await db.query(`SELECT status FROM affiliate_sales ORDER BY received_at`)).rows.map((r) => r.status)).toEqual(['due', 'waiting']);
  });
});
