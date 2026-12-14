/** Awin Publisher API sync (programmes, templates, feeds, transactions) with a stubbed fetch. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed, awinConfig, parseAwinFeedList, mapAwinStatus } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';
import { resolveFeedUrl } from '../src/handlers/discovery.js';

const DB = process.env.TEST_DATABASE_URL!;
const TOKEN = 'tok-not-real', KEY = 'feedkey-not-real';
const env: Record<string, string> = { DATABASE_URL: DB, AFFILIATE_ENABLED: 'true', AWIN_API_TOKEN: TOKEN, AFF_AWIN: '3186699', AWIN_FEED_KEY: KEY };
let db: pg.Pool;
const seen: string[] = [];
let joined: any[] = [];
let txns: any[] = [];
const run = (code: string, e = env) => processJob(db, e, { id: `t-${Date.now()}-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const FEEDLIST = `"Advertiser ID","Advertiser Name","Primary Region","Membership Status","Datafeed Format","Feed ID","Feed Name","Language","Vertical","Last Imported","Last Checked","No of products","URL"
"78586","Needs No Label","GB","active","CSV","9001","Default","en","Fashion","2026-12-13","2026-12-13","2","https://productdata.awin.com/datafeed/download/apikey/${KEY}/fid/9001/format/csv/"
"55555","Not Joined Ltd","GB","notjoined","CSV","9002","Default","en","Home","2026-12-13","2026-12-13","10","https://productdata.awin.com/datafeed/download/apikey/${KEY}/fid/9002/format/csv/"`;
const FEED = `aw_product_id,product_name,brand_name,search_price,currency,aw_deep_link,merchant_image_url,ean
p1,Organic cotton tee,Needs No Label,25.00,GBP,https://www.awin1.com/pclick.php?p=1&a=3186699&m=78586,https://img.example/1.jpg,5012345678900
p2,Linen shirt,Needs No Label,45.00,GBP,https://www.awin1.com/pclick.php?p=2&a=3186699&m=78586,https://img.example/2.jpg,`;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const u = new URL(String(input)); seen.push(u.toString());
    const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
    if (u.hostname === 'api.awin.com') {
      if ((init?.headers as Record<string, string>).Authorization !== `Bearer ${TOKEN}`) return new Response(`{"error":"bad token ${TOKEN}"}`, { status: 401 });
      if (u.pathname === '/publishers/3186699/programmes') return json(joined);
      if (u.pathname === '/publishers/3186699/transactions/') return json(u.searchParams.get('dateType') === 'transaction' ? txns : txns.slice(0, 1));
    }
    if (u.hostname === 'ui.awin.com' && u.pathname === `/productdata-darwin-download/publisher/3186699/${KEY}/1/feedList`) return new Response(FEEDLIST, { status: 200 });
    if (u.hostname === 'productdata.awin.com' && u.pathname.includes(`/apikey/${KEY}/fid/9001/`)) return new Response(FEED, { status: 200 });
    return new Response('not found', { status: 404 });
  });
});
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

describe('Awin', () => {
  it('reads only its env vars and needs a numeric publisher id', () => {
    expect(awinConfig({ AWIN_API_TOKEN: 't' })).toBeNull();
    expect(awinConfig({ AWIN_API_TOKEN: 't', AFF_AWIN: 'abc' })).toBeNull();
    expect(awinConfig(env)).toMatchObject({ publisherId: '3186699', feedKey: KEY });
  });

  it('keeps the feed key out of stored URLs and resolves it only at fetch time', () => {
    const rows = parseAwinFeedList(FEEDLIST, KEY);
    expect(rows).toHaveLength(2);
    expect(rows[0]).toMatchObject({ advertiserId: 78586, membership: 'active', feedId: '9001' });
    expect(rows.every((r) => !r.url.includes(KEY) && r.url.includes('{env:AWIN_FEED_KEY}'))).toBe(true);
    expect(resolveFeedUrl(rows[0]!.url, env)).toContain(`/apikey/${KEY}/`);
    expect(() => resolveFeedUrl('https://x.example/{env:DATABASE_URL}', env)).toThrow(/only AWIN_FEED_KEY/);
    expect(() => resolveFeedUrl(rows[0]!.url, {})).toThrow(/not set/);
  });

  it('A19 saves joined advertisers as programmes with cread.php templates and registers their feeds', async () => {
    joined = [
      { id: 78586, name: 'Needs No Label', displayUrl: 'https://www.needsnolabel.com', currencyCode: 'GBP', primaryRegion: { countryCode: 'GB', name: 'United Kingdom' }, validDomains: [{ domain: 'needsnolabel.com' }, { domain: 'shop.needsnolabel.com' }] },
      { id: 88453, name: 'Wondershare Global', displayUrl: 'https://www.wondershare.com', currencyCode: 'USD', primaryRegion: { countryCode: 'US' }, validDomains: [] },
    ];
    const r = await run('A19');
    expect(r.awin.programmes).toEqual({ joined: 2, created: 2, suspended: 0 });
    expect(r.awin.feeds).toEqual({ registered: 1, updated: 0, disabled: 0 });
    const p = (await db.query(`SELECT ap.status, ap.countries, ap.payout_currency, t.template, t.allowed_hosts, t.publisher_id_ref FROM affiliate_programmes ap
      JOIN affiliate_link_templates t ON t.programme_id=ap.id WHERE ap.checks->>'awin_mid'='78586'`)).rows[0];
    expect(p).toMatchObject({ status: 'approved', countries: ['GB'], payout_currency: 'GBP', publisher_id_ref: 'AFF_AWIN',
      template: 'https://www.awin1.com/cread.php?awinmid=78586&awinaffid={publisherId}&ued={encodedUrl}', allowed_hosts: ['needsnolabel.com', 'shop.needsnolabel.com'] });
    const f = (await db.query(`SELECT url, links_are_tracked, enabled FROM product_feeds WHERE name='Awin feed 9001'`)).rows[0];
    expect(f.url).not.toContain(KEY); expect(f).toMatchObject({ links_are_tracked: true, enabled: true });
    // a second sync does not duplicate templates or feeds
    const r2 = await run('A19');
    expect(r2.awin.programmes.created).toBe(0);
    expect((await db.query(`SELECT count(*)::int n FROM affiliate_link_templates t JOIN affiliate_programmes ap ON ap.id=t.programme_id WHERE ap.checks->>'integration'='awin'`)).rows[0].n).toBe(2);
    expect((await db.query(`SELECT count(*)::int n FROM product_feeds`)).rows[0].n).toBe(1);
  });

  it('A06 imports the joined feed using the key from env', async () => {
    const r = await run('A06');
    expect(r.results[0]).toMatchObject({ feed: 'Awin feed 9001', rows: 2 });
    const offers = (await db.query(`SELECT tracked_url FROM offers ORDER BY tracked_url`)).rows;
    expect(offers).toHaveLength(2);
    expect(new URL(offers[0].tracked_url).hostname).toBe('www.awin1.com');
  });

  it('A47 imports transactions per advertiser; declined is reversed, paid stays paid', async () => {
    expect(mapAwinStatus({ commissionStatus: 'approved', paidToPublisher: true } as any)).toBe('paid');
    const base = { transactionDate: '2026-12-10T10:00:00', saleAmount: { amount: 50, currency: 'GBP' }, clickRefs: { clickRef: 'o1' } };
    txns = [
      { ...base, id: 1, advertiserId: 78586, commissionStatus: 'approved', commissionAmount: { amount: 4, currency: 'GBP' } },
      { ...base, id: 2, advertiserId: 78586, commissionStatus: 'declined', commissionAmount: { amount: 3, currency: 'GBP' } },
      { ...base, id: 3, advertiserId: 99999, commissionStatus: 'pending', commissionAmount: { amount: 1, currency: 'GBP' } },
    ];
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements', '["commission report imported or network reporting API configured"]'::jsonb)
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`);
    const r = await run('A47');
    expect(r.awin).toMatchObject({ fetched: 3, inserted: 2, unknownAdvertiser: 1 });
    const rows = (await db.query(`SELECT network_transaction_id id, status, amount::float, sub_id FROM commissions ORDER BY 1`)).rows;
    expect(rows).toEqual([{ id: '1', status: 'approved', amount: 4, sub_id: 'o1' }, { id: '2', status: 'reversed', amount: 3, sub_id: 'o1' }]);
  });

  it('suspends advertisers no longer joined and disables their feeds; bad token errors hide the token', async () => {
    joined = joined.slice(1);
    const r = await run('A19');
    expect(r.awin.programmes.suspended).toBe(1);
    expect(r.awin.feeds.disabled).toBe(1);
    const bad = await run('A19', { ...env, AWIN_API_TOKEN: 'wrong' });
    expect(bad.awin.programmesError).toMatch(/401/);
    const r2 = await run('A47', { ...env, AWIN_API_TOKEN: TOKEN.replace('tok', 'xx') });
    expect(JSON.stringify(r2.awin)).not.toContain('xx-not-real');
  });
});

describe('Awin feed key input', () => {
  it('accepts a pasted feed-list or download URL and extracts the key', async () => {
    const { awinFeedKeyFrom } = await import('@gacp/db');
    const k = '0123456789abcdef0123456789abcdef';
    expect(awinFeedKeyFrom(k)).toBe(k);
    expect(awinFeedKeyFrom(`https://ui.awin.com/productdata-darwin-download/publisher/3186699/${k}/1/feedList`)).toBe(k);
    expect(awinFeedKeyFrom(`https://productdata.awin.com/datafeed/download/apikey/${k}/fid/1/format/csv/`)).toBe(k);
    expect(awinFeedKeyFrom('https://example.com/nothing')).toBeNull();
  });
});
