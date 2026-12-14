/** A42 / A43 / A44 / A21 on real order rows. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool; let supplierId: string; let offerId: string;
const env = { DATABASE_URL: DB, DROPSHIPPING_ENABLED: 'true', PAYPAL_CLIENT_ID: 'x' };
const run = (code: string) => processJob(db, env, { id: `f-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const order = async (status: string, paidHoursAgo: number, total = 20) => (await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, status, idempotency_key, paid_at)
  VALUES ('b@example.com','US','USD',$1,$1,$2,$3, now() - make_interval(hours => $4)) RETURNING id`, [total, status, `k-${Math.random()}`, paidHoursAgo])).rows[0].id as string;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  supplierId = (await db.query(`UPDATE suppliers SET status='verified', api_available=true WHERE name='CJdropshipping' RETURNING id`)).rows[0].id;
  const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance) VALUES ('lamp','Desk lamp','physical','active','{}') RETURNING id`)).rows[0].id;
  offerId = (await db.query(`INSERT INTO offers (product_id, model, supplier_id, country_code, currency_code, price, shipping_price, min_price, status, availability, source_merchant, source_product_id, cost_breakdown)
    VALUES ($1,'dropship',$2,'US','USD',20,4,18,'active','in_stock','CJdropshipping','cj:P1','{"fixed":{"supplierCost":9,"shipping":4}}') RETURNING id`, [p, supplierId])).rows[0].id;
});
afterAll(async () => { await db?.end(); });

describe('order operations agents', () => {
  it('A42 moves paid orders to fulfilment and escalates by age, stock and margin', async () => {
    const fresh = await order('paid', 1); const old = await order('paid', 30);
    for (const id of [fresh, old]) await db.query(`INSERT INTO order_items (order_id, offer_id, quantity, unit_price) VALUES ($1,$2,1,20)`, [id, offerId]);
    const r = await run('A42');
    expect(r).toMatchObject({ movedToFulfilment: 2, awaitingSupplierOrder: 2, escalated: 1, marginWarnings: 0 });
    expect(r.automaticSupplierOrdering).toMatch(/owner places/);
    await db.query(`UPDATE offers SET availability='out_of_stock', cost_breakdown='{"fixed":{"supplierCost":19,"shipping":4}}'`);
    const r2 = await run('A42');
    expect(r2).toMatchObject({ stockWarnings: 2, marginWarnings: 2 });
    expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE dedupe_key LIKE 'a42-%'`)).rows[0].n).toBe(5);
  });

  it('A43 flags forwarded orders without tracking after 72 h and shipments past the follow-up window', async () => {
    const id = await order('forwarded', 100);
    await db.query(`INSERT INTO supplier_orders (order_id, supplier_id, idempotency_key, status, placed_at) VALUES ($1,$2,$3,'placed', now() - interval '80 hours')`, [id, supplierId, `so-${id}`]);
    const shipped = await order('shipped', 900);
    await db.query(`UPDATE orders SET shipped_at = now() - interval '30 days' WHERE id=$1`, [shipped]);
    expect(await run('A43')).toMatchObject({ forwardedWithoutTracking: 1, shippedPastWindow: 1 });
  });

  it('A44 tracks refunds until PayPal confirms them', async () => {
    const id = await order('refund_pending', 5);
    expect((await run('A44')).refundsPending).toBe(1);
    await db.query(`UPDATE orders SET status='refunded' WHERE id=$1`, [id]);
    expect((await run('A44')).closedAfterRefund).toBe(1);
  });

  it('A21 scores suppliers only from real order history', async () => {
    const r = await run('A21');
    expect(r.scored).toBe(0);
    const b = (await db.query(`SELECT score, score_breakdown FROM suppliers WHERE id=$1`, [supplierId])).rows[0];
    expect(b.score).toBeNull();
    expect(b.score_breakdown.orders).toBe(1);
  });
});
