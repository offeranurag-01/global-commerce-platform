/** Admitad API sync with a stubbed fetch. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed, admitadConfig, admitadTemplate, mapAdmitadStatus } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const env: Record<string, string> = { DATABASE_URL: DB, AFFILIATE_ENABLED: 'true', ADMITAD_CLIENT_ID: 'cid', ADMITAD_CLIENT_SECRET: 'sec-not-real', SITE_URL: 'https://buysense.online' };
let db: pg.Pool; let programmes: any[] = []; let actions: any[] = []; const calls: URL[] = []; let tokenBody = ''; let tokenAuth = '';
const run = (code: string, e = env) => processJob(db, e, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const u = new URL(String(input)); calls.push(u);
    const json = (d: unknown, s = 200) => new Response(JSON.stringify(d), { status: s });
    const h = init?.headers as Record<string, string>;
    if (u.pathname === '/token/') {
      tokenBody = String(init?.body); tokenAuth = h.Authorization;
      return h.Authorization === `Basic ${Buffer.from('cid:sec-not-real').toString('base64')}` ? json({ access_token: 'acc', expires_in: 604800 }) : json({ error: 'invalid_client sec-wrong' }, 401);
    }
    if (h.Authorization !== 'Bearer acc') return json({}, 401);
    if (u.pathname === '/websites/v2/') return json({ results: [{ id: 111, name: 'Other', site_url: 'https://other.example', status: 'active' }, { id: 2623999, name: 'BUYSENSE', site_url: 'https://buysense.online/', status: 'active' }] });
    if (u.pathname === '/advcampaigns/website/2623999/') return json({ results: programmes, _meta: { count: programmes.length } });
    if (u.pathname === '/statistics/actions/') return json({ results: actions });
    return json({}, 404);
  });
});
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

describe('Admitad', () => {
  it('config, status mapping and gotolink template', () => {
    expect(admitadConfig({ ADMITAD_CLIENT_ID: 'x' })).toBeNull();
    expect(admitadConfig(env)).toMatchObject({ siteHost: 'buysense.online', websiteId: null });
    expect(admitadTemplate('https://ad.admitad.com/g/abc123/?i=5')).toBe('https://ad.admitad.com/g/abc123/?ulp={encodedUrl}&subid={subId}');
    expect(['pending', 'approved_but_stalled', 'approved', 'declined', 'x'].map((s) => mapAdmitadStatus({ status: s, paid: 0 }))).toEqual(['pending', 'pending', 'approved', 'reversed', null]);
    expect(mapAdmitadStatus({ status: 'approved', paid: 1 })).toBe('paid');
  });

  it('A19 finds the BUYSENSE ad space and saves connected programmes with link templates', async () => {
    programmes = [{ id: 501, name: 'Shop One', site_url: 'https://www.shopone.example/', gotolink: 'https://ad.admitad.com/g/aaa111/', connection_status: 'active', connected: true, currency: 'USD', regions: [{ region: 'US' }, { region: 'XX' }] },
      { id: 502, name: 'No Link', site_url: 'https://nolink.example/', connection_status: 'active', connected: true }];
    const r = await run('A19');
    expect(r.admitad).toEqual({ adSpace: 2623999, connected: 2, created: 2, suspended: 0, noLink: 1 });
    expect(tokenBody).toContain('grant_type=client_credentials');
    expect(tokenAuth).toMatch(/^Basic /);
    const t = (await db.query(`SELECT ap.status, ap.countries, t.template, t.allowed_hosts FROM affiliate_programmes ap JOIN affiliate_link_templates t ON t.programme_id=ap.id WHERE ap.checks->>'admitad_id'='501'`)).rows[0];
    expect(t).toEqual({ status: 'approved', countries: ['US'], template: 'https://ad.admitad.com/g/aaa111/?ulp={encodedUrl}&subid={subId}', allowed_hosts: ['shopone.example'] });
    // build a link for an offer of that programme
    const pid = (await db.query(`SELECT id FROM affiliate_programmes WHERE checks->>'admitad_id'='501'`)).rows[0].id;
    const prod = (await db.query(`INSERT INTO products (slug, title, product_type) VALUES ('s1','S1','physical') RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, programme_id, country_code, currency_code, price, destination_url, status, source_merchant, source_product_id) VALUES ($1,'affiliate',$2,'US','USD',9,'https://www.shopone.example/p/1','pending','Shop One','x1')`, [prod, pid]);
    await run('A19');
    const url = new URL((await db.query(`SELECT tracked_url FROM offers WHERE source_product_id='x1'`)).rows[0].tracked_url);
    expect(url.hostname).toBe('ad.admitad.com'); expect(url.searchParams.get('ulp')).toBe('https://www.shopone.example/p/1');
  });

  it('A47 imports actions per programme and moves its cursor', async () => {
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements', '["commission report imported or network reporting API configured"]'::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`);
    actions = [{ action_id: 9, status: 'approved', payment: '2.50', currency: 'USD', cart: '40.00', action_date: '2026-12-12 10:00:00', subid: 'o1', advcampaign_id: 501, paid: 0 }];
    const a = await run('A47');
    expect(a.admitad).toMatchObject({ fetched: 1, inserted: 1, unknownProgramme: 0 });
    expect((await db.query(`SELECT status, amount::float, currency_code FROM commissions`)).rows).toEqual([{ status: 'approved', amount: 2.5, currency_code: 'USD' }]);
    calls.length = 0;
    await run('A47');
    expect(calls.find((u) => u.pathname === '/statistics/actions/')!.searchParams.get('status_updated_start')).toMatch(/^\d\d\.\d\d\.\d{4} \d\d:\d\d:\d\d$/);
  });

  it('suspends programmes no longer connected; bad secret is hidden', async () => {
    programmes = programmes.slice(1);
    expect((await run('A19')).admitad.suspended).toBe(1);
    const bad = await run('A19', { ...env, ADMITAD_CLIENT_SECRET: 'sec-wrong' });
    expect(bad.admitad.error).toMatch(/token 401/); expect(bad.admitad.error).not.toContain('sec-wrong');
  });
});
