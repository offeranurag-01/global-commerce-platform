/** Owner 17 Dec 2026: "find it for me" requests (A40) and the Product Finder (A62). Stubbed SMTP and CJ. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, resetSupplierTokensForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';
import { gapKeyword, nameMatches } from '../src/handlers/finder.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_USER: 'info@example.test', SMTP_PASSWORD: 'x', SITE_URL: 'https://shop.example', CJ_API_KEY: 'cj-key', LLM_API_KEY: 'sk-test', LLM_PROVIDER: 'anthropic', DEFAULT_MARKET: 'US' };
let db: pg.Pool; const mails: any[] = []; const cjAdds: string[] = []; const cjSearches: string[] = [];
const run = (code: string) => processJob(db, env, { id: `t-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
let cat: string;
const product = async (slug: string, title: string, price: number) => {
  const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, category_id) VALUES ($1,$2,'physical','active',$3) RETURNING id`, [slug, title, cat])).rows[0].id;
  await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id) VALUES ($1,'affiliate','US','USD',$2,'active','Shop A',$3)`, [p, price, slug]);
  await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id) VALUES ($1,'affiliate','US','USD',$2,'active','Shop B',$3)`, [p, price + 5, slug]);
};
const request = (text: string, terms: string, max: number) => db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, active, confirmed_at)
  VALUES ('shopper@example.test',$1,$2,$3,'USD',md5(random()::text),md5(random()::text),true,now()) RETURNING id`, [text, terms, max]);

beforeAll(async () => {
  process.env.CJ_QPS_DELAY_MS = '0'; resetSupplierTokensForTests();
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  cat = (await db.query(`SELECT id FROM categories WHERE parent_id IS NULL ORDER BY slug LIMIT 1`)).rows[0].id;
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { mails.push(m); return { messageId: `id-${mails.length}` }; }, verify: async () => true }) as never);
  vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
    const u = new URL(String(input)); const json = (d: unknown) => new Response(JSON.stringify(d), { status: 200 });
    if (u.pathname.endsWith('/authentication/getAccessToken')) return json({ result: true, data: { accessToken: 'cj-access' } });
    if (u.pathname.endsWith('/product/listV2')) {
      const kw = u.searchParams.get('keyWord')!; cjSearches.push(kw);
      expect(u.searchParams.get('countryCode')).toBe('US');
      if (kw === 'yoga mat') return json({ result: true, data: { content: [{ productList: [
        { id: 'Y1', nameEn: 'Non-slip Yoga Mat 6mm', sku: 'S1', sellPrice: '8.50', bigImage: 'https://x/1.jpg' },
        { id: 'Y2', nameEn: 'Yoga Mats Thick TPE', sku: 'S2', sellPrice: '9.10-12.00' },
        { id: 'Y3', nameEn: 'Yoga Mat Bag', sku: 'S3', sellPrice: '4' },
        { id: 'Z9', nameEn: 'Resistance band', sku: 'S4', sellPrice: '3' }] }] } });
      if (kw === 'pet toy') { // 100 on page 1, 4 on page 2
        const page = Number(u.searchParams.get('page')), n = page === 1 ? 100 : page === 2 ? 4 : 0;
        return json({ result: true, data: { content: [{ productList: Array.from({ length: n }, (_, i) => ({ id: `P${page}-${i}`, nameEn: `Pet toy ${page}-${i}`, sku: `P${i}`, sellPrice: '5' })) }] } });
      }
      return json({ result: true, data: { content: [] } });
    }
    if (u.pathname.endsWith('/product/addToMyProduct')) { cjAdds.push(JSON.parse(String(init?.body)).productId); return json({ result: true }); }
    return new Response('not found', { status: 404 });
  });
});
afterAll(async () => { vi.unstubAllGlobals(); setMailTransportForTests(null as never); await db?.end(); });

describe('A40 find-it-for-me requests', () => {
  it('emails only real matches under budget, once, with store comparison and a stop link; never re-sends the same product', async () => {
    await product('travel-kettle', 'Travel kettle 0.5L', 25);
    await product('big-kettle', 'Kettle 1.7L steel', 60);
    const id = (await request('I need a kettle under $40', 'kettle', 40)).rows[0].id;
    const r = await run('A40');
    expect(r).toMatchObject({ shoppingRequestsChecked: 1, shoppingRequestEmails: 1 });
    expect(mails).toHaveLength(1);
    expect(mails[0].text).toContain('https://shop.example/p/travel-kettle');
    expect(mails[0].text).toContain('compared across 2 stores');
    expect(mails[0].text).not.toContain('big-kettle');
    expect(mails[0].text).toMatch(/Nothing has been bought/);
    expect(mails[0].headers['List-Unsubscribe']).toMatch(/\/api\/requests\/stop\?token=/);
    await db.query(`UPDATE shopping_requests SET last_notified_at = now() - interval '2 days' WHERE id=$1`, [id]);
    expect((await run('A40')).shoppingRequestEmails).toBe(0); // the same product is not sent twice
    expect(mails).toHaveLength(1);
  });

  it('Price Watch with a preferred brand only sends that brand (owner 18 Dec item 2)', async () => {
    await db.query(`UPDATE shopping_requests SET active=false`);
    await product('acme-blender', 'Acme blender 600W', 30);
    await product('other-blender', 'Generic blender 500W', 20);
    const id = (await request('blender', 'blender', 50)).rows[0].id;
    await db.query(`UPDATE shopping_requests SET brand='Acme', country_code='US' WHERE id=$1`, [id]);
    const before = mails.length;
    expect((await run('A40')).shoppingRequestEmails).toBe(1);
    const m = mails[before];
    expect(m.text).toContain('/p/acme-blender'); expect(m.text).not.toContain('other-blender');
    expect(m.text).toContain('(brand: Acme)'); expect(m.text).toContain('delivered to US'); expect(m.text).toMatch(/This watch runs until \d{4}-\d{2}-\d{2}/);
  });

  it('expires requests after 30 days', async () => {
    await db.query(`UPDATE shopping_requests SET expires_at = now() - interval '1 minute'`);
    expect((await run('A40')).shoppingRequestsExpired).toBe(1);
  });
});

describe('A62 Product Finder (S8, owner 17 Dec 2026)', () => {
  it('keyword and name matching', () => {
    expect(gapKeyword('I want a YOGA mat under 20')).toBe('yoga mat');
    expect(nameMatches('yoga mat', 'Yoga Mats Thick')).toBe(true);
    expect(nameMatches('yoga mat', 'Resistance band')).toBe(false);
  });

  it('finds wanted products at the supplier (US warehouse), adds at most 2 relevant ones to My Products and hands them to A06', async () => {
    await db.query(`INSERT INTO search_history (query, results) VALUES ('yoga mat',0),('yoga mat',0),('unobtainium widget',0)`);
    await request('find me a yoga mat', 'yoga mat', 30);
    const r = await run('A62');
    expect(r).toMatchObject({ addedToMyProducts: 2, handedToA06: ['yoga mat'] });
    expect(cjSearches[0]).toBe('yoga mat'); // shopper request first
    expect(cjAdds).toEqual(['Y1', 'Y2']);
    expect((await db.query(`SELECT count(*)::int n FROM agent_tasks WHERE agent_code='A06' AND created_by='A62'`)).rows[0].n).toBe(1);
    const g = (await db.query(`SELECT keyword, status, requests, searches FROM product_gaps ORDER BY keyword`)).rows;
    expect(g).toEqual([{ keyword: 'unobtainium widget', status: 'open', requests: 0, searches: 1 }, { keyword: 'yoga mat', status: 'added', requests: 1, searches: 2 }]);
  });

  it('closes the gap once the product is live, and A40 then emails the shopper who asked', async () => {
    await product('non-slip-yoga-mat', 'Non-slip Yoga Mat 6mm', 19);
    await run('A62');
    expect((await db.query(`SELECT status FROM product_gaps WHERE keyword='yoga mat'`)).rows[0].status).toBe('stocked');
    const before = mails.length;
    await run('A40');
    expect(mails.length).toBe(before + 1);
    expect(mails.at(-1).text).toContain('/p/non-slip-yoga-mat');
  });

  it('gives up on a keyword after 3 tries with no supplier match', async () => {
    for (let i = 0; i < 3; i++) { await db.query(`UPDATE product_gaps SET last_searched_at = now() - interval '2 days' WHERE keyword='unobtainium widget'`); await run('A62'); }
    expect((await db.query(`SELECT status, attempts FROM product_gaps WHERE keyword='unobtainium widget'`)).rows[0]).toEqual({ status: 'not_found', attempts: 3 });
  });

  it('market sourcing carries on to items it has not taken yet, then to the next page, and stops at the daily limit (owner 25 Dec 2026)', async () => {
    const again = () => db.query(`UPDATE system_settings SET value = value - 'pet toy' WHERE key='a62_trend_sourcing'`);
    const pet = () => cjAdds.filter((x) => x.startsWith('P'));
    const progress = async () => (await db.query(`SELECT value FROM system_settings WHERE key='a62_trend_progress'`)).rows[0].value;
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('team_signals', '{"hotKeywords":[{"keyword":"pet toy"}]}') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`);
    await db.query(`DELETE FROM system_settings WHERE key='a62_trend_progress'`);
    const have = (await db.query(`SELECT id FROM products LIMIT 1`)).rows[0].id;
    const stock = (from: number, to: number, page = 1) => db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id)
      SELECT $1,'dropship','US','USD',9,'active','CJ','cj:P' || $4::int || '-' || i FROM generate_series($2::int,$3::int) i`, [have, from, to, page]);
    await again();
    cjAdds.length = 0;
    expect((await run('A62')).addedFromMarketDemand).toBe(5);
    expect(pet()).toEqual(['P1-0', 'P1-1', 'P1-2', 'P1-3', 'P1-4']);
    await stock(0, 97); await again(); cjAdds.length = 0;
    await run('A62');
    expect(pet()).toEqual(['P1-98', 'P1-99']); // skips the ones on the site, finishes the page
    expect((await progress()).pages['pet toy']).toBe(2);
    await stock(98, 99); await again(); cjAdds.length = 0;
    await run('A62');
    expect(pet()).toEqual(['P2-0', 'P2-1', 'P2-2', 'P2-3']);
    expect(await progress()).toMatchObject({ added: 11, pages: { 'pet toy': 1 } }); // last page done: starts again from the first
    await db.query(`UPDATE system_settings SET value = value || '{"added":100}' WHERE key='a62_trend_progress'`); await again(); cjAdds.length = 0;
    expect((await run('A62')).addedFromMarketDemand).toBe(0);
    expect(pet()).toEqual([]);
  });
});
