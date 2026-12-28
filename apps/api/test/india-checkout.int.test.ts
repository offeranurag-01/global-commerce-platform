/**
 * India checkout through Cashfree (25 Dec 2026), against a local stand-in for Cashfree's PG API.
 * Proves: off by default; totals from our prices only; "paid" only from Cashfree's own order record with the same amount;
 * webhook signature on the raw body; duplicates ignored; /checkout/availability/IN stays closed until switched on.
 * Prices and GST rates below are SYNTHETIC test values, set on the shared settings object only inside this test.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import http from 'node:http';
import { randomBytes, createHmac } from 'node:crypto';

const SECRET = 'test-secret-key';
const orders = new Map<string, { order_id: string; order_amount: number; order_currency: string; order_status: string }>();
let lastCreate: any = null; let lastIdem: string | undefined;
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    const send = (o: unknown, code = 200) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    if (req.headers['x-client-secret'] !== SECRET || req.headers['x-api-version'] !== '2026-01-01') return send({ message: 'auth' }, 401);
    if (req.method === 'POST' && req.url === '/orders') {
      const j = JSON.parse(body); lastCreate = j; lastIdem = req.headers['x-idempotency-key'] as string;
      const o = orders.get(j.order_id) ?? { order_id: j.order_id, order_amount: j.order_amount, order_currency: j.order_currency, order_status: 'ACTIVE' };
      orders.set(j.order_id, o);
      return send({ ...o, cf_order_id: 555, payment_session_id: 'session_' + j.order_id });
    }
    const m = req.url!.match(/^\/orders\/([^/]+)(\/payments)?$/);
    if (m && req.method === 'GET') {
      const o = orders.get(decodeURIComponent(m[1]));
      if (!o) return send({ message: 'not found' }, 404);
      if (m[2]) return send(o.order_status === 'PAID' ? [{ cf_payment_id: 9001, payment_status: 'SUCCESS', payment_amount: o.order_amount }] : []);
      return send(o);
    }
    send({}, 404);
  });
});

let db: pg.Pool; let app: any; let srv: any; let core: any;
const key = () => randomBytes(12).toString('hex');
const buyer = (over: Record<string, unknown> = {}) => ({
  idempotencyKey: key(), name: 'Test Buyer', email: 'buyer@example.test', phone: '+91 98765 43210',
  address: { line1: '1 Test Road', city: 'Lucknow', state: 'Uttar Pradesh', pincode: '226010' },
  items: [{ id: 'powder-amla', quantity: 2 }], ...over,
});
const sign = (raw: string, ts: string) => createHmac('sha256', SECRET).update(ts + raw).digest('base64');

// Synthetic test figures only; the real ones live in packages/core own-products-in.ts.
const OFF = { gstJar: null, gstPlant: null, gstDecorated: null, plantPricesIncludeGst: false, deliveryJars: null, deliveryPlants: null, jarFssai: null };
const TIERS = { tiers: [{ upToItems: 1, inr: 80 }, { upToItems: 5, inr: 150 }] };
const SET = { gstJar: 0.05, gstPlant: 0.18, gstDecorated: null, plantPricesIncludeGst: false, deliveryJars: TIERS, deliveryPlants: TIERS, jarFssai: '10000000000001' };
let SAVED: any;
beforeAll(async () => {
  await new Promise<void>((r) => mock.listen(0, '127.0.0.1', () => r()));
  const port = (mock.address() as { port: number }).port;
  Object.assign(process.env, {
    NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000', FORM_RATE_LIMIT_PER_MINUTE: '1000',
    CASHFREE_API_BASE: `http://127.0.0.1:${port}`,
  });
  delete process.env.CASHFREE_CHECKOUT;
  const { migrate, seed } = await import('@gacp/db');
  core = await import('@gacp/core');
  SAVED = { ...core.INDIA_SHOP };
  Object.assign(core.INDIA_SHOP, OFF);
  const { createApp } = await import('../dist/main.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); srv = app.getHttpServer();
});
afterAll(async () => { if (SAVED) Object.assign(core.INDIA_SHOP, SAVED); await app?.close(); await db?.end(); mock.close(); });

describe('India checkout (Cashfree)', () => {
  it('is off by default and India availability stays closed', async () => {
    const c = await request(srv).get('/india-checkout/config').expect(200);
    expect(c.body.available).toBe(false);
    expect(c.body.items).toEqual([]);
    const a = await request(srv).get('/checkout/availability/IN').expect(200);
    expect(a.body).toMatchObject({ available: false, provider: null });
    await request(srv).post('/india-checkout/orders').send(buyer()).expect(503);
  });

  it('refuses shoppers while Cashfree is in sandbox, and without GST and delivery figures', async () => {
    Object.assign(process.env, { CASHFREE_CHECKOUT: 'on', CASHFREE_ENV: 'sandbox', CASHFREE_APP_ID: 'app', CASHFREE_SECRET_KEY: SECRET });
    await request(srv).post('/india-checkout/orders').send(buyer()).expect(503);
    process.env.CASHFREE_ENV = 'production';
    const c = await request(srv).get('/india-checkout/config').expect(200);
    expect(c.body.available).toBe(false);
    expect(c.body.reasons.join(' ')).toContain('GST rates or delivery charges are not set');
    await request(srv).post('/india-checkout/orders').send(buyer()).expect(400);
  });

  it('prices from our list (GST included, one delivery charge) and ignores anything else in the request', async () => {
    Object.assign(core.INDIA_SHOP, SET);
    const jar = core.POWDER_JARS.find((j: any) => j.id === 'powder-amla');
    const unit = Math.round(jar.priceInr * 1.05);
    const c = await request(srv).get('/india-checkout/config').expect(200);
    expect(c.body.available).toBe(true);
    expect(c.body.items.find((i: any) => i.id === 'powder-amla').priceInr).toBe(unit);
    expect(c.body.items.find((i: any) => i.id === 'powder-amla').deliveryByQty).toEqual([80, 150, 150, 150, 150]);
    const a = await request(srv).get('/checkout/availability/IN').expect(200);
    expect(a.body).toMatchObject({ available: true, provider: 'cashfree', scope: 'own-products' });

    const r = await request(srv).post('/india-checkout/orders').send({ ...buyer(), totalInr: 1, priceInr: 1 }).expect(201);
    expect(r.body.totalInr).toBe(unit * 2 + 150); // two items: the 2-5 item charge
    expect(r.body.paymentSessionId).toBe('session_' + r.body.orderRef);
    expect(lastCreate).toMatchObject({ order_amount: unit * 2 + 150, order_currency: 'INR', customer_details: { customer_phone: '9876543210' } });
    expect(lastCreate.order_meta.return_url).toContain(`order_id=${r.body.orderRef}`);
    expect(lastIdem).toMatch(/^[0-9a-f]{36}$/);
    const row = (await db.query(`SELECT status, address_enc, total_inr::float t FROM india_orders WHERE order_ref=$1`, [r.body.orderRef])).rows[0];
    expect(row).toMatchObject({ status: 'payment_pending', t: unit * 2 + 150 });
    expect(row.address_enc).not.toContain('Test Road');
  });

  it('rejects items we do not sell online, bad phone numbers and bulk powders', async () => {
    await request(srv).post('/india-checkout/orders').send(buyer({ items: [{ id: 'bulk-amla-seedless', quantity: 1 }] })).expect(400);
    await request(srv).post('/india-checkout/orders').send(buyer({ items: [{ id: 'some-partner-item', quantity: 1 }] })).expect(400);
    const six = await request(srv).post('/india-checkout/orders').send(buyer({ items: [{ id: 'powder-amla', quantity: 6 }] })).expect(400);
    expect(six.body.message).toContain('WhatsApp'); // above five items: no online payment
    core.INDIA_SHOP.jarFssai = null; // FSSAI number not set: shoppers can't buy jars
    await request(srv).post('/india-checkout/orders').send(buyer({ idempotencyKey: 'fssai-check-0000001' })).expect(400);
    expect((await request(srv).get('/india-checkout/config').expect(200)).body.items.some((i: any) => i.kind === 'jar')).toBe(false);
    core.INDIA_SHOP.jarFssai = SET.jarFssai;
    await request(srv).post('/india-checkout/orders').send(buyer({ phone: '12345' })).expect(400);
  });

  it('marks paid only when Cashfree itself says PAID for the same amount', async () => {
    const r = await request(srv).post('/india-checkout/orders').send(buyer()).expect(201);
    const ref = r.body.orderRef;
    // The buyer lands on the return page but Cashfree still says ACTIVE: not paid.
    expect((await request(srv).get(`/india-checkout/orders/${ref}`).expect(200)).body.status).toBe('payment_pending');
    // PAID for a different amount: still not paid.
    orders.get(ref)!.order_status = 'PAID'; orders.get(ref)!.order_amount = 1;
    expect((await request(srv).get(`/india-checkout/orders/${ref}`).expect(200)).body.status).toBe('payment_pending');
    orders.get(ref)!.order_amount = r.body.totalInr;
    expect((await request(srv).get(`/india-checkout/orders/${ref}`).expect(200)).body.status).toBe('paid');
    const row = (await db.query(`SELECT cf_payment_id, paid_at, notified_at, is_test FROM india_orders WHERE order_ref=$1`, [ref])).rows[0];
    expect(row.cf_payment_id).toBe('9001');
    expect(row.paid_at).not.toBeNull();
    expect(row.notified_at).not.toBeNull();
    expect(row.is_test).toBe(false);
  });

  it('webhook: needs a valid signature on the raw body, then checks with Cashfree; repeats are ignored', async () => {
    const r = await request(srv).post('/india-checkout/orders').send(buyer()).expect(201);
    const ref = r.body.orderRef;
    orders.get(ref)!.order_status = 'PAID';
    const raw = JSON.stringify({ type: 'PAYMENT_SUCCESS_WEBHOOK', data: { order: { order_id: ref, order_amount: r.body.totalInr }, payment: { cf_payment_id: 42, payment_status: 'SUCCESS' } } });
    const ts = String(Math.floor(Date.now() / 1000));
    const bad = await request(srv).post('/india-checkout/webhook').set('content-type', 'application/json').set('x-webhook-timestamp', ts).set('x-webhook-signature', 'nope').send(raw).expect(200);
    expect(bad.body.ignored).toBe('signature not verified');
    expect((await db.query(`SELECT status FROM india_orders WHERE order_ref=$1`, [ref])).rows[0].status).toBe('payment_pending');
    // Same JSON with different spacing breaks the signature: proves we check the exact bytes.
    await request(srv).post('/india-checkout/webhook').set('content-type', 'application/json').set('x-webhook-timestamp', ts).set('x-webhook-signature', sign(raw, ts))
      .send(JSON.stringify(JSON.parse(raw), null, 2)).expect(200).then((x) => expect(x.body.ignored).toBe('signature not verified'));
    const ok = await request(srv).post('/india-checkout/webhook').set('content-type', 'application/json').set('x-webhook-timestamp', ts).set('x-webhook-signature', sign(raw, ts)).send(raw).expect(200);
    expect(ok.body).toEqual({ ok: true });
    expect((await db.query(`SELECT status FROM india_orders WHERE order_ref=$1`, [ref])).rows[0].status).toBe('paid');
    const again = await request(srv).post('/india-checkout/webhook').set('content-type', 'application/json').set('x-webhook-timestamp', ts).set('x-webhook-signature', sign(raw, ts)).send(raw).expect(200);
    expect(again.body.duplicate).toBe(true);
    const old = String(Math.floor(Date.now() / 1000) - 3600);
    const stale = await request(srv).post('/india-checkout/webhook').set('content-type', 'application/json').set('x-webhook-timestamp', old).set('x-webhook-signature', sign(raw, old)).send(raw).expect(200);
    expect(stale.body.ignored).toBe('signature not verified');
  });

  it('credits the affiliate once when the order is paid: a share of the item price without GST or delivery', async () => {
    const CODE = 'ABCD2345';
    await db.query(`INSERT INTO affiliate_accounts (name, email, code, stats_token, terms_version) VALUES ('Test Affiliate','aff@example.test',$1,$2,'t')`, [CODE, randomBytes(24).toString('hex')]);
    const { matureAffiliateSales } = await import('@gacp/db');
    const pay = async (over: Record<string, unknown>) => {
      const r = await request(srv).post('/india-checkout/orders').send(buyer(over)).expect(201);
      orders.get(r.body.orderRef)!.order_status = 'PAID';
      for (let i = 0; i < 2; i++) expect((await request(srv).get(`/india-checkout/orders/${r.body.orderRef}`).expect(200)).body.status).toBe('paid');
      return { ref: r.body.orderRef as string, total: r.body.totalInr as number, sales: (await db.query(`SELECT source, sale_amount::float sale, commission::float commission, trim(currency_code) currency, status, note FROM affiliate_sales WHERE reference=$1`, [r.body.orderRef])).rows };
    };
    const plant = core.indiaShopItems(core.INDIA_SHOP).find((i: any) => i.kind === 'plant');
    const net = Math.round((plant.priceInr / 1.18) * 100) / 100;
    const a = await pay({ affiliateCode: CODE.toLowerCase(), items: [{ id: plant.id, quantity: 1 }] });
    expect(a.sales).toHaveLength(1);
    expect(a.sales[0]).toMatchObject({ source: 'order', currency: 'INR', status: 'waiting', note: null });
    expect(a.sales[0].sale).toBeCloseTo(net, 1);
    expect(a.sales[0].commission).toBeCloseTo(core.studioCommission(net), 1);
    // The link never changes the price.
    expect(a.total).toBe((await pay({ items: [{ id: plant.id, quantity: 1 }] })).total);
    // Jars: without the owner's rates the amount waits for the owner; with them it is worked out.
    expect((await pay({ affiliateCode: CODE })).sales[0]).toMatchObject({ commission: null, note: expect.stringContaining('Powder rates are not set') });
    await db.query(`INSERT INTO system_settings (key, value) VALUES ($1,'{"jar":0.1,"bulk":0.01}') ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [core.AFFILIATE_POWDER_KEY]);
    const j = await pay({ affiliateCode: CODE });
    expect(j.sales[0].commission).toBeCloseTo(j.sales[0].sale * 0.1, 1);
    // No link, an unknown code or the affiliate's own order: nothing recorded, and the order still goes through.
    expect((await pay({})).sales).toHaveLength(0);
    expect((await pay({ affiliateCode: 'ZZZZ9999' })).sales).toHaveLength(0);
    expect((await pay({ affiliateCode: CODE, email: 'aff@example.test' })).sales).toHaveLength(0);
    // A credit lost to a restart is recovered by the daily run, once, with the same amount.
    const own = (await db.query(`SELECT count(*)::int n FROM affiliate_sales`)).rows[0].n;
    await db.query(`DELETE FROM affiliate_sales WHERE reference=$1`, [j.ref]);
    for (let i = 0; i < 2; i++) await matureAffiliateSales(db, new Date());
    expect((await db.query(`SELECT count(*)::int n FROM affiliate_sales`)).rows[0].n).toBe(own);
    expect((await db.query(`SELECT commission::float c FROM affiliate_sales WHERE reference=$1`, [j.ref])).rows[0].c).toBe(j.sales[0].commission);
    // A refunded order loses its commission; the others become due after the wait.
    await db.query(`UPDATE india_orders SET status='refunded' WHERE order_ref=$1`, [a.ref]);
    await matureAffiliateSales(db, new Date(Date.now() + 40 * 86_400_000));
    const st = async (ref: string) => (await db.query(`SELECT status FROM affiliate_sales WHERE reference=$1`, [ref])).rows[0].status;
    expect(await st(a.ref)).toBe('void'); expect(await st(j.ref)).toBe('due');
  });

  it('owner-test mode: shoppers are refused, and the switch keeps availability closed', async () => {
    process.env.CASHFREE_CHECKOUT = 'admin';
    await request(srv).post('/india-checkout/orders').send(buyer()).expect(403);
    expect((await request(srv).get('/checkout/availability/IN').expect(200)).body.available).toBe(false);
    expect((await request(srv).get('/india-checkout/config').expect(200)).body.available).toBe(false);
    await request(srv).get('/admin/india-orders').expect(401);
    Object.assign(core.INDIA_SHOP, OFF);
    process.env.CASHFREE_CHECKOUT = 'off';
  });
});
