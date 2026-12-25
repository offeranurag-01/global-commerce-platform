import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';

let db: pg.Pool;
beforeAll(async () => {
  const { migrate, seed } = await import('@gacp/db');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

const cb = { fixed: { supplierCost: 4, shipping: 5, packaging: 0, paymentFixedFee: 0.49, dutiesAndTaxes: 0 }, rates: { paymentProcessingRate: 0.0349, fxRate: 0, returnProvisionRate: 0.03, replacementProvisionRate: 0.02, riskReserveRate: 0.02 }, targetMargin: 0.3, minimumMargin: 0.2 };
const q = (shipping: number) => ({ shipping, currency: 'USD' as const, days: '8-12', method: 'CJPacket', shipsFrom: 'CN' });

describe('Singapore and Canada offers (24 Dec, owner opened both)', () => {
  it('creates sellable offers only where the supplier really delivers at a positive margin, and never touches the US offer', async () => {
    const { syncCountryOffers } = await import('@gacp/db');
    const cat = (await db.query(`SELECT id FROM categories LIMIT 1`)).rows[0].id;
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('yoga-bands','Yoga bands','physical',$1,'active','{}') RETURNING id`, [cat])).rows[0].id;
    const p2 = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('desk-lamp','Desk lamp','physical',$1,'active','{}') RETURNING id`, [cat])).rows[0].id;
    for (const [pid, src] of [[p, 'cj:PID1'], [p2, 'cj:PID2']])
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, min_price, status, availability, source_merchant, source_product_id, cost_breakdown)
        VALUES ($1,'dropship','US','USD',16.5,5,12,'active','in_stock','CJdropshipping',$2,$3)`, [pid, src, JSON.stringify(cb)]);
    const us = (await db.query(`SELECT id, price::float, status, cost_breakdown FROM offers WHERE country_code='US' ORDER BY source_product_id`)).rows;

    // Nothing opened yet: no quote, no offer.
    let calls = 0;
    const none = await syncCountryOffers(db, {}, { quote: async () => { calls++; return q(6); } });
    expect(none.countries).toEqual([]); expect(calls).toBe(0);

    await db.query(`UPDATE countries SET direct_sales_enabled=true WHERE code IN ('SG','CA')`);
    // PID1: SG $6 freight, CA no rate. PID2: SG fine, CA freight far above the margin.
    const quote = async (_e: unknown, id: string, c: string) => (c === 'SG' ? q(6) : id === 'cj:PID1' ? null : q(500));
    const st = await syncCountryOffers(db, {}, { quote: quote as never });
    expect(st).toMatchObject({ countries: ['CA', 'SG'], quoted: 4, listed: 2, noRate: 1, unprofitable: 1, errors: 0 });
    const sg = (await db.query(`SELECT price::float, min_price::float, shipping_price::float, status, delivery_info, currency_code, availability, cost_breakdown FROM offers WHERE country_code='SG' AND source_product_id='cj:PID1'`)).rows[0];
    expect(sg).toMatchObject({ status: 'pending', currency_code: 'USD', shipping_price: 6, availability: 'in_stock', delivery_info: 'Ships from the supplier abroad, about 8-12 days (supplier estimate)' });
    expect(sg.price).toBeGreaterThan(16); expect(sg.price).toBe(sg.min_price);
    expect(sg.cost_breakdown.fixed.shipping).toBe(6);
    const ca = (await db.query(`SELECT price::float, status, cost_breakdown, delivery_info FROM offers WHERE country_code='CA' ORDER BY source_product_id`)).rows;
    expect(ca.map((r) => [r.status, r.price, r.cost_breakdown])).toEqual([['disabled', 0, null], ['disabled', 0, null]]);
    expect(ca[1].delivery_info).toMatch(/costs too much/);
    expect((await db.query(`SELECT id, price::float, status, cost_breakdown FROM offers WHERE country_code='US' ORDER BY source_product_id`)).rows).toEqual(us);

    // Re-run within 20 hours: no new freight quotes.
    calls = 0;
    const again = await syncCountryOffers(db, {}, { quote: async () => { calls++; return q(6); } });
    expect(calls).toBe(0); expect(again.listed).toBe(0);

    // A15 keeps the price and the supplier cost follows the US offer's latest sync.
    await db.query(`UPDATE offers SET status='active' WHERE country_code='SG'`);
    await db.query(`UPDATE offers SET cost_breakdown=jsonb_set(cost_breakdown,'{fixed,supplierCost}','5') WHERE country_code='US' AND source_product_id='cj:PID1'`);
    expect((await syncCountryOffers(db, {}, { quote: quote as never })).costsSynced).toBe(1);
    expect((await db.query(`SELECT (cost_breakdown->'fixed'->>'supplierCost')::float c FROM offers WHERE country_code='SG' AND source_product_id='cj:PID1'`)).rows[0].c).toBe(5);

    // An offer on sale about to expire is quoted before a product never quoted; a "can't ship there" answer is kept for a week; the time limit stops the run.
    const p3 = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('tote','Tote','physical',$1,'active','{}') RETURNING id`, [cat])).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, min_price, status, availability, source_merchant, source_product_id, cost_breakdown)
      VALUES ($1,'dropship','US','USD',16.5,5,12,'active','in_stock','CJdropshipping','cj:PID3',$2)`, [p3, JSON.stringify(cb)]);
    await db.query(`UPDATE offers SET last_verified_at=now() - interval '40 hours' WHERE country_code<>'US' AND (status='disabled' OR source_product_id='cj:PID1')`);
    const asked: string[] = [];
    const log = async (_e: unknown, id: string, c: string) => { asked.push(`${c} ${id}`); return q(6); };
    expect((await syncCountryOffers(db, {}, { quote: log as never, maxMs: 0 })).quoted).toBe(0);
    await syncCountryOffers(db, {}, { quote: log as never });
    expect(asked[0]).toBe('SG cj:PID1');
    expect(asked.slice(1).sort()).toEqual(['CA cj:PID3', 'SG cj:PID3']);
    await db.query(`DELETE FROM offers WHERE source_product_id='cj:PID3'`);

    // The US offer goes out of stock: the Singapore one closes with it.
    await db.query(`UPDATE offers SET availability='out_of_stock' WHERE country_code='US' AND source_product_id='cj:PID2'`);
    expect((await syncCountryOffers(db, {}, { quote: quote as never })).closedWithUsOffer).toBe(1);
    expect((await db.query(`SELECT status FROM offers WHERE country_code='SG' AND source_product_id='cj:PID2'`)).rows[0].status).toBe('stale');

    // The owner switches Singapore off again: its offers stop showing.
    await db.query(`UPDATE countries SET direct_sales_enabled=false WHERE code='SG'`);
    const off = await syncCountryOffers(db, {}, { quote: quote as never });
    expect(off.closedCountryOff).toBe(1); expect(off.countries).toEqual(['CA']);
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE country_code='SG' AND status IN ('active','pending')`)).rows[0].n).toBe(0);
  });

  it('migration 0092 switches on Singapore and Canada only, with an audit row', async () => {
    const { readFileSync } = await import('node:fs');
    const sql = readFileSync(new URL('../../../packages/db/migrations/0092_open_sg_ca_checkout.sql', import.meta.url), 'utf8');
    await db.query(`UPDATE countries SET direct_sales_enabled=false`);
    await db.query(sql);
    expect((await db.query(`SELECT code FROM countries WHERE direct_sales_enabled ORDER BY code`)).rows.map((r) => r.code)).toEqual(['CA', 'SG']);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='country_direct_sales' AND actor='system'`)).rows[0].n).toBe(2);
  });
});
