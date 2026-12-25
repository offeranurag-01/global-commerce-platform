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

describe('shipping dry run (23 Dec)', () => {
  it('prices top US direct offers for other countries from supplier quotes, and changes no offer', async () => {
    const { shippingDryRun } = await import('@gacp/db');
    const cat = (await db.query(`SELECT id FROM categories LIMIT 1`)).rows[0].id;
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('yoga-bands','Yoga bands','physical',$1,'active','{}') RETURNING id`, [cat])).rows[0].id;
    const cb = { fixed: { supplierCost: 4, shipping: 5, packaging: 0, paymentFixedFee: 0.49, dutiesAndTaxes: 0 }, rates: { paymentProcessingRate: 0.0349, fxRate: 0, returnProvisionRate: 0.03, replacementProvisionRate: 0.02, riskReserveRate: 0.02 }, targetMargin: 0.3, minimumMargin: 0.2 };
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, min_price, status, availability, source_merchant, source_product_id, cost_breakdown)
      VALUES ($1,'dropship','US','USD',16.5,5,12,'active','in_stock','CJdropshipping','cj:PID1',$2)`, [p, JSON.stringify(cb)]);
    const before = (await db.query(`SELECT count(*)::int n, sum(price)::float s FROM offers`)).rows[0];
    const quote = async (_env: unknown, id: string, c: string) => (c === 'SG' ? { shipping: 6, currency: 'USD' as const, days: '8-12', method: 'CJPacket', shipsFrom: 'CN' } : c === 'AU' ? null : (() => { throw new Error('boom'); })());
    const rows = await shippingDryRun(db, {}, ['SG', 'AU', 'CA'], 20, quote as never);
    expect(rows).toHaveLength(1);
    const sg = rows[0]!.countries.SG!;
    expect(sg).toMatchObject({ shipping: 6, days: '8-12', method: 'CJPacket' });
    expect(sg.margin).toBeCloseTo(0.3, 2);
    expect(sg.price).toBeGreaterThan(16);
    expect(rows[0]!.countries.AU!.note).toBe('supplier has no rate for this country');
    expect(rows[0]!.countries.CA!.note).toMatch(/quote failed: boom/);
    expect((await db.query(`SELECT count(*)::int n, sum(price)::float s FROM offers`)).rows[0]).toEqual(before);
    // Feed-imported offers have no margin band of their own: A15's rule applies (dropship = accessories band).
    await db.query(`UPDATE offers SET cost_breakdown = jsonb_set(jsonb_set(cost_breakdown, '{targetMargin}', 'null'), '{minimumMargin}', 'null')`);
    const again = await shippingDryRun(db, {}, ['SG'], 20, quote as never);
    expect(again[0]!.countries.SG!.price).toBeGreaterThan(0);
    expect(again[0]!.countries.SG!.minimumMargin).toBeGreaterThan(0);
  });
});
