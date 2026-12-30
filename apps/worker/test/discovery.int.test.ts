/** A06 feed import end to end (S8, AC3, AC4, AC10, AC11). Requires TEST_DATABASE_URL. Network is stubbed. */
import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
let env: Record<string, string> = { DATABASE_URL: DB, BACKUP_MODE: 'external' };
let db: pg.Pool;
let feedBody = '';
const run = (code: string) => processJob(db, env, { id: `t-${Date.now()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never);

const CSV = (rows: string[]) => 'aw_product_id,product_name,search_price,currency,aw_deep_link,brand_name,ean,in_stock,merchant_category,description\n' + rows.join('\n') + '\n';
const ROW1 = '1,Acme Wireless Mouse M100,19.99,GBP,https://www.awin1.com/pclick.php?p=1&a=123,Acme,4006381333931,1,Computer Accessories,A wireless mouse';
const ROW2 = '2,Replica designer handbag,49.00,GBP,https://www.awin1.com/pclick.php?p=2&a=123,NoName,,1,Bags,bag';
const ROW3 = '3,Acme Keyboard K200,39.00,GBP,https://www.awin1.com/pclick.php?p=3&a=123,Acme,,1,Computer Accessories,keyboard';

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  vi.stubGlobal('fetch', async () => new Response(feedBody, { status: 200 }));
  await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements','["at least one authorised product feed configured"]') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`);
  await db.query(`INSERT INTO product_feeds (name, merchant_name, model, format, url, country_code, default_currency, links_are_tracked, usage_authorisation)
    VALUES ('awin-acme-gb','Acme Store','affiliate','csv','https://feeds.example/acme.csv','GB','GBP',true,'Awin programme 123 terms allow product feed display')`);
});
afterAll(async () => { vi.unstubAllGlobals(); await db?.end(); });

describe('A06 product discovery', () => {
  it('imports an authorised feed with provenance, price history and a compliance screen', async () => {
    feedBody = CSV([ROW1, ROW2, ROW3]);
    const r = await run('A06') as any;
    expect(r.results[0]).toMatchObject({ rows: 3, created: 3 });
    const o = (await db.query(`SELECT o.*, p.status pstatus, p.compliance FROM offers o JOIN products p ON p.id=o.product_id WHERE source_product_id='1'`)).rows[0];
    expect(o).toMatchObject({ status: 'pending', source_merchant: 'Acme Store', country_code: 'GB', pstatus: 'research' });
    expect(o.tracked_url).toContain('a=123');
    expect(o.permitted_usage).toContain('Awin programme 123');
    expect(o.import_batch_id).toBeTruthy();
    const bag = (await db.query(`SELECT p.compliance FROM products p JOIN offers o ON o.product_id=p.id WHERE o.source_product_id='2'`)).rows[0];
    expect(bag.compliance).toMatchObject({ legal: false, flags: ['counterfeit'] });
    expect(Number((await db.query(`SELECT count(*) FROM price_history`)).rows[0].count)).toBe(3);
  });

  it('re-import updates instead of duplicating; price changes are recorded (AC10)', async () => {
    feedBody = CSV([ROW1.replace('19.99', '17.49'), ROW2, ROW3]);
    const r = await run('A06') as any;
    expect(r.results[0]).toMatchObject({ created: 0, updated: 3, priceChanges: 1 });
    expect(Number((await db.query(`SELECT count(*) FROM products`)).rows[0].count)).toBe(3);
    expect(Number((await db.query(`SELECT count(*) FROM offers`)).rows[0].count)).toBe(3);
  });

  it('marks offers stale when the feed stops listing them (AC11)', async () => {
    feedBody = CSV([ROW1, ROW3]);
    await run('A06');
    const s = (await db.query(`SELECT status FROM offers WHERE source_product_id='2'`)).rows[0];
    expect(s.status).toBe('stale');
  });

  it('an item already on sale comes off when its row can no longer be used: price-only title, Japanese title for the UK (28 Dec)', async () => {
    const G = '4,Garden chair,29.00,GBP,https://www.awin1.com/pclick.php?p=4&a=123,Acme,,1,Garden,chair';
    const T = '5,Turntable,59.00,GBP,https://www.awin1.com/pclick.php?p=5&a=123,Acme,,1,Tools,turntable';
    feedBody = CSV([ROW1, ROW3, G, T]);
    await run('A06');
    await db.query(`UPDATE offers SET status='active' WHERE source_product_id IN ('4','5')`);
    feedBody = CSV([ROW1, ROW3, G.replace('Garden chair', 'Lifetime $20'), T.replace('Turntable', '電動ターンテーブル')]);
    const r = await run('A06') as any;
    expect(r.results[0]).toMatchObject({ rows: 2, rejected: 2, staleMarked: 2 });
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE source_product_id IN ('4','5') AND status='stale'`)).rows[0].n).toBe(2);
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE source_product_id IN ('1','3') AND status<>'stale'`)).rows[0].n).toBe(2);
  });

  it('a second merchant selling the same GTIN attaches to the same product (AC4)', async () => {
    await db.query(`UPDATE product_feeds SET enabled=false`);
    await db.query(`INSERT INTO product_feeds (name, merchant_name, model, format, url, country_code, default_currency, links_are_tracked, usage_authorisation)
      VALUES ('other-gb','Other Shop','affiliate','csv','https://feeds.example/other.csv','GB','GBP',true,'Programme terms allow feed use')`);
    feedBody = CSV(['X9,Acme Mouse M100 Black,18.00,GBP,https://www.awin1.com/pclick.php?p=9&a=123,Acme,4006381333931,1,Accessories,mouse']);
    await run('A06');
    const r = (await db.query(`SELECT count(DISTINCT product_id) n, count(*) offers FROM offers WHERE product_id IN (SELECT product_id FROM offers WHERE source_product_id='1')`)).rows[0];
    expect(Number(r.n)).toBe(1); expect(Number(r.offers)).toBe(2);
  });

  it("a store's foreign-price feed leaves a country where it already has local prices, and stays where it has none (28 Dec)", async () => {
    await db.query(`UPDATE product_feeds SET enabled=false`);
    const feed = (name: string, merchant: string) => db.query(`INSERT INTO product_feeds (name, merchant_name, model, format, url, country_code, default_currency, links_are_tracked, usage_authorisation)
      VALUES ($1,$2,'affiliate','csv','https://feeds.example/scan.csv','US','USD',true,'Programme terms allow feed use')`, [name, merchant]);
    const row = (id: string, title: string, cur: string) => `${id},${title},189.00,${cur},https://www.awin1.com/pclick.php?p=${id}&a=123,Scanco,,1,Scanners,x`;
    const live = async (id: string) => (await db.query(`SELECT status FROM offers WHERE source_product_id=$1`, [id])).rows[0]?.status;
    await feed('scan-eu', 'Scan Store');
    feedBody = CSV([row('SCAN1', 'Scanner turntable stand', 'EUR'), row('SCAN2', 'Scanner tripod mount', 'EUR')]);
    expect((await run('A06') as any).results[0]).toMatchObject({ rows: 2, rejected: 0 }); // only foreign prices so far: kept
    await db.query(`UPDATE offers SET status='active' WHERE source_product_id IN ('SCAN1','SCAN2')`);
    await db.query(`UPDATE product_feeds SET enabled=false`);
    await feed('scan-us', 'Scan Store');
    feedBody = CSV([row('SCAN3', 'Desktop scanner pro', 'USD')]);
    await run('A06');
    await db.query(`UPDATE offers SET status='active' WHERE source_product_id='SCAN3'`);
    await db.query(`UPDATE product_feeds SET enabled=(name='scan-eu')`);
    feedBody = CSV([row('SCAN1', 'Scanner turntable stand', 'EUR'), row('SCAN2', 'Scanner tripod mount', 'EUR')]);
    expect((await run('A06') as any).results[0]).toMatchObject({ rows: 0, rejected: 2, staleMarked: 2 });
    expect([await live('SCAN1'), await live('SCAN2'), await live('SCAN3')]).toEqual(['stale', 'stale', 'active']);
  });

  it('activates affiliate offers only when AFFILIATE_ENABLED and the product is live', async () => {
    await db.query(`UPDATE products SET status='active' WHERE id=(SELECT product_id FROM offers WHERE source_product_id='1')`);
    let r = await run('A09') as any;
    expect(r.offersActivated.affiliate).toBe(0);
    env = { ...env, AFFILIATE_ENABLED: 'true' };
    r = await run('A09') as any;
    expect(r.offersActivated.affiliate).toBeGreaterThan(0);
    env = { DATABASE_URL: DB, BACKUP_MODE: 'external' };
  });

  it('supplier (dropship) feeds store cost, not price; dynamic pricing sets the price once categorised', async () => {
    await db.query(`UPDATE product_feeds SET enabled=false`);
    await db.query(`INSERT INTO product_feeds (name, merchant_name, model, format, url, country_code, default_currency, usage_authorisation)
      VALUES ('supplier-us','Supplier X','dropship','csv','https://feeds.example/sup.csv','US','USD','Supplier agreement permits resale')`);
    feedBody = 'id,title,price,link,shipping_cost,availability\nS1,Desk lamp LED,10.00,https://supplier.example/s1,5.00,in stock\nS2,Floor lamp,20.00,https://supplier.example/s2,,in stock\n';
    await run('A06');
    const s1 = (await db.query(`SELECT o.price::float, o.cost_breakdown, o.product_id FROM offers o WHERE source_product_id='S1'`)).rows[0];
    expect(s1.price).toBe(0);
    expect(s1.cost_breakdown.fixed).toMatchObject({ supplierCost: 10, shipping: 5 });
    const s2 = (await db.query(`SELECT cost_breakdown FROM offers WHERE source_product_id='S2'`)).rows[0];
    expect(s2.cost_breakdown).toBeNull(); // delivery cost unknown → cannot price
    const cat = (await db.query(`SELECT id FROM categories WHERE margin_key='home' LIMIT 1`)).rows[0].id;
    await db.query(`UPDATE products SET category_id=$2 WHERE id=$1`, [s1.product_id, cat]);
    const r = await run('A15') as any;
    expect(r.repriced).toBe(1);
    const priced = (await db.query(`SELECT price::float, min_price::float FROM offers WHERE source_product_id='S1'`)).rows[0];
    expect(priced.price).toBeGreaterThan(15);
  });

  it('offers outside the slice of a large feed keep a fresh price, so they stay on sale (29 Dec)', async () => {
    env = { DATABASE_URL: DB, BACKUP_MODE: 'external', AFFILIATE_ENABLED: 'true' };
    await db.query(`UPDATE product_feeds SET enabled=false`);
    await db.query(`INSERT INTO product_feeds (name, merchant_name, model, format, url, country_code, default_currency, links_are_tracked, usage_authorisation, max_rows_per_run)
      VALUES ('big-gb','Big Store','affiliate','csv','https://feeds.example/big.csv','GB','GBP',true,'Programme terms allow feed use',2)`);
    const row = (n: number, price: string, stock = 1) => `B${n},Acme Desk Lamp Model ${n},${price},GBP,https://www.awin1.com/pclick.php?p=9${n}&a=123,Acme,,${stock},Home,lamp ${n}`;
    const names = ['B1', 'B2', 'B3', 'B4', 'B5'];
    feedBody = CSV([1, 2, 3, 4, 5].map((n) => row(n, '10.00')));
    for (let i = 0; i < 3; i++) await run('A06'); // 2 + 2 + 1 rows: the first full pass
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE source_merchant='Big Store'`)).rows[0].n).toBe(5);
    await db.query(`UPDATE offers SET status=CASE WHEN source_product_id='B5' THEN 'stale' WHEN source_product_id='B4' THEN 'disabled' ELSE 'active' END,
        price_observed_at=now() - interval '30 hours', last_verified_at=now() - interval '30 hours' WHERE source_merchant='Big Store'`);
    // Next run imports B1 and B2 only. B3 changed price, B4 was switched off by us, B5 had gone stale, B6 is new to us.
    feedBody = CSV([row(1, '10.00'), row(2, '10.00'), row(3, '12.50'), row(4, '10.00'), row(5, '10.00', 0), row(6, '10.00')]);
    const r = await run('A06') as any;
    expect(r.results[0]).toMatchObject({ rows: 2, total: 6, refreshed: 3, priceChanges: 1 });
    const o = Object.fromEntries((await db.query(`SELECT source_product_id id, price::float price, status, availability, price_observed_at > now() - interval '5 minutes' fresh FROM offers WHERE source_merchant='Big Store'`)).rows.map((x) => [x.id, x]));
    expect(Object.keys(o).sort()).toEqual(names); // the refresh never creates offers
    expect(names.every((n) => o[n].fresh)).toBe(true);
    expect(o.B3).toMatchObject({ price: 12.5, status: 'active' });
    expect(o.B4.status).toBe('disabled');
    expect(o.B5).toMatchObject({ status: 'pending', availability: 'out_of_stock' });
    expect((await db.query(`SELECT count(*)::int n FROM price_history h JOIN offers f ON f.id=h.offer_id WHERE f.source_merchant='Big Store' AND f.source_product_id='B3'`)).rows[0].n).toBe(2);
    env = { DATABASE_URL: DB, BACKUP_MODE: 'external' };
  });
});
