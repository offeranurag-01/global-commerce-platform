/** Cuelinks API v3 client, A19 link conversion and A47 transaction sync, with a stubbed fetch (no network). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, afterEach, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed, cuelinksConfig, cuelinksToCommissions, mapCuelinksStatus, markCuelinksIntegrated, cuelinksConvert } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const KEY = 'test-key-not-real';
const env: Record<string, string> = { DATABASE_URL: DB, AFFILIATE_ENABLED: 'true', CUELINKS_API_KEY: KEY, CUELINKS_CHANNEL_ID: '342266' };
let db: pg.Pool; let product = ''; let prog = '';
const run = (code: string, e = env) => processJob(db, e, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const calls: { method: string; url: URL; body?: any; auth?: string }[] = [];
let txns: any[] = [];

function fakeCuelinks() {
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const url = new URL(String(input)); const body = init?.body ? JSON.parse(String(init.body)) : undefined;
    calls.push({ method: init?.method ?? 'GET', url, body, auth: (init?.headers as Record<string, string>)?.Authorization });
    const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
    if ((init?.headers as Record<string, string>)?.Authorization !== `Token ${KEY}`) return json(401, { error: 'invalid token' });
    const path = url.pathname.replace('/pub_api/v3', '');
    if (path === '/links/convert') {
      const affiliated = !String(body.url).includes('nopay.example');
      return json(200, { data: { tracking_url: `https://linksredirect.com/?cid=${body.channel_id}&source=api&url=${encodeURIComponent(body.url)}`, affiliated, original_url: body.url, campaign: affiliated ? { id: 1, name: 'Acme' } : null } });
    }
    if (path === '/transactions') {
      const page = Number(url.searchParams.get('page'));
      return json(200, { data: page === 1 ? txns : [], meta: { page, next_page: null } });
    }
    return json(404, { error: 'not found' });
  });
}

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  prog = (await db.query(`SELECT id FROM affiliate_programmes WHERE name='Cuelinks'`)).rows[0].id;
  product = (await db.query(`INSERT INTO products (slug, title, product_type) VALUES ('acme-kettle','Acme kettle','physical') RETURNING id`)).rows[0].id;
  fakeCuelinks();
});
afterEach(() => { calls.length = 0; });
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

const offer = async (src: string, dest: string) => (await db.query(`INSERT INTO offers (product_id, model, programme_id, country_code, currency_code, price, destination_url, status, source_merchant, source_product_id)
  VALUES ($1,'affiliate',$2,'IN','INR',999,$3,'pending','Acme',$4) RETURNING id`, [product, prog, dest, src])).rows[0].id as string;

describe('Cuelinks client', () => {
  it('reads only CUELINKS_API_KEY / CUELINKS_CHANNEL_ID', () => {
    expect(cuelinksConfig({})).toBeNull();
    expect(cuelinksConfig(env)).toMatchObject({ key: KEY, channelId: 342266 });
    expect(cuelinksConfig({ CUELINKS_API_KEY: 'k', CUELINKS_CHANNEL_ID: 'abc' })?.channelId).toBeNull();
  });

  it('sends the token header and channel id, and hides the key in errors', async () => {
    const r = await cuelinksConvert(cuelinksConfig(env)!, 'https://acme.example/p/1', 'sub1');
    expect(r.affiliated).toBe(true);
    expect(calls[0]).toMatchObject({ method: 'POST', auth: `Token ${KEY}`, body: { url: 'https://acme.example/p/1', channel_id: 342266, subid: 'sub1' } });
    expect(calls[0].url.toString()).toBe('https://developers.cuelinks.com/pub_api/v3/links/convert');
    await expect(cuelinksConvert({ key: 'wrong', channelId: 1, base: 'https://developers.cuelinks.com/pub_api/v3' }, 'https://a.example')).rejects.toThrow('401');
  });

  it('maps statuses and skips other channels and rows without a commission', () => {
    expect(['pending', 'validated', 'payable', 'invoice_raised', 'paid', 'rejected', 'odd'].map(mapCuelinksStatus)).toEqual(['pending', 'approved', 'approved', 'approved', 'paid', 'reversed', null]);
    const base = { transaction_date: '2026-12-01T10:00:00Z', updated_at: '2026-12-02T00:00:00Z', sale_amount: '1000.00', currency: 'INR', sub_id: null };
    const { rows, skipped } = cuelinksToCommissions([
      { ...base, id: 1, status: 'validated', user_commission: '45.50', channel_id: 342266 },
      { ...base, id: 2, status: 'pending', user_commission: '10', channel_id: 999 },
      { ...base, id: 3, status: 'pending', user_commission: null, channel_id: 342266 },
    ], 342266);
    expect(rows).toEqual([{ transactionId: '1', status: 'approved', amount: 45.5, currency: 'INR', saleAmount: 1000, eventAt: new Date(base.transaction_date), subId: null }]);
    expect(skipped).toBe(2);
  });
});

describe('A19 / A47 with Cuelinks', () => {
  it('does nothing with Cuelinks until the live self-test has marked the programme integrated', async () => {
    const id = await offer('c1', 'https://acme.example/p/1');
    await run('A47');
    await run('A19');
    expect(calls).toHaveLength(0);
    expect((await db.query(`SELECT status FROM offers WHERE id=$1`, [id])).rows[0].status).toBe('suspended');
  });

  it('converts links through the API and leaves merchants that do not pay without a link', async () => {
    await markCuelinksIntegrated(db, 342266);
    await offer('c2', 'https://nopay.example/x');
    const r = await run('A19');
    expect(r).toMatchObject({ cuelinksConverted: 1, cuelinksNotAffiliated: 1, cuelinksErrors: 0 });
    const ok = (await db.query(`SELECT tracked_url FROM offers WHERE source_product_id='c1'`)).rows[0].tracked_url;
    expect(new URL(ok).hostname).toBe('linksredirect.com');
    expect((await db.query(`SELECT tracked_url FROM offers WHERE source_product_id='c2'`)).rows[0].tracked_url).toBeNull();
    // a second run keeps the converted link valid and does not convert it again
    calls.length = 0;
    const r2 = await run('A19');
    expect(r2.disabled).toBe(0);
    expect(calls.filter((c) => c.body?.url === 'https://acme.example/p/1')).toHaveLength(0);
  });

  it('syncs transactions into the ledger incrementally, and a paid commission never regresses', async () => {
    const t = { transaction_date: '2026-12-01T10:00:00Z', updated_at: '2026-12-02T00:00:00Z', sale_amount: '2000.00', currency: 'INR', channel_id: 342266, sub_id: 'offer-x' };
    txns = [{ ...t, id: 501, status: 'pending', user_commission: '80.00' }, { ...t, id: 502, status: 'paid', user_commission: '20.00' }];
    const a = await run('A47');
    expect(a.cuelinks).toMatchObject({ fetched: 2, inserted: 2 });
    const firstSince = calls.find((c) => c.url.pathname.endsWith('/transactions'))!.url.searchParams.get('updated_since');
    txns = [{ ...t, id: 501, status: 'validated', user_commission: '80.00' }, { ...t, id: 502, status: 'pending', user_commission: '20.00' }];
    calls.length = 0;
    const b = await run('A47');
    expect(b.cuelinks).toMatchObject({ fetched: 2, updated: 1, refused: 1 });
    const since2 = calls.find((c) => c.url.pathname.endsWith('/transactions'))!.url.searchParams.get('updated_since');
    expect(new Date(since2!).getTime()).toBeGreaterThan(new Date(firstSince!).getTime());
    const rows = (await db.query(`SELECT network_transaction_id id, status, amount::float FROM commissions WHERE programme_id=$1 ORDER BY 1`, [prog])).rows;
    expect(rows).toEqual([{ id: '501', status: 'approved', amount: 80 }, { id: '502', status: 'paid', amount: 20 }]);
  });

  it('A47 skips Cuelinks if an admin suspends the programme', async () => {
    await db.query(`UPDATE affiliate_programmes SET status='suspended' WHERE id=$1`, [prog]);
    await db.query(`INSERT INTO affiliate_programmes (name, kind, status) VALUES ('Other live','network','approved')`);
    const r = await run('A47');
    expect(r.cuelinks.skipped).toMatch(/^programme is suspended/);
    await markCuelinksIntegrated(db, 342266);
    expect((await db.query(`SELECT status FROM affiliate_programmes WHERE id=$1`, [prog])).rows[0].status).toBe('suspended');
    await db.query(`UPDATE affiliate_programmes SET status='integrated' WHERE id=$1`, [prog]);
  });

  it('records a failed sync without throwing', async () => {
    const r = await run('A47', { ...env, CUELINKS_API_KEY: 'wrong' });
    expect(r.cuelinks.error).toMatch(/401/);
    expect(r.cuelinks.error).not.toContain('wrong');
  });
});
