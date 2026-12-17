/**
 * Checkout (S15) against a local stand-in for PayPal's REST API. This proves OUR logic:
 * gates, server-side totals, idempotency, paid-only-on-verified-capture, webhook verification
 * and replay protection, amount mismatch handling. It does NOT prove PayPal itself works with
 * our credentials; that is the sandbox test (AC23), pending the owner's sandbox keys.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import http from 'node:http';
import { randomBytes } from 'node:crypto';

const seen: { path: string; requestId?: string }[] = [];
let captureAmount = '110.00';
let lastCreate: any = null;
const mock = http.createServer((req, res) => {
  let body = '';
  req.on('data', (c) => (body += c));
  req.on('end', () => {
    seen.push({ path: req.url!, requestId: req.headers['paypal-request-id'] as string | undefined });
    const send = (o: unknown) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    if (req.url === '/v1/oauth2/token') return send({ access_token: 'tok', expires_in: 3600 });
    if (req.url === '/v2/checkout/orders') {
      const j = JSON.parse(body); lastCreate = j;
      return send({ id: 'PP-' + String(j.purchase_units[0].custom_id ?? 'selftest').slice(0, 8), status: 'PAYER_ACTION_REQUIRED', links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/checkoutnow?token=x' }], echo: j });
    }
    if (req.url?.endsWith('/capture'))
      return send({ id: 'x', status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'CAP-' + randomBytes(4).toString('hex'), status: 'COMPLETED', amount: { value: captureAmount, currency_code: 'USD' } }] } }] });
    if (req.url === '/v1/notifications/webhooks/wh')
      return send({ url: 'https://buysense.online/api/webhooks/paypal', event_types: ['PAYMENT.CAPTURE.COMPLETED', 'PAYMENT.CAPTURE.REFUNDED', 'PAYMENT.CAPTURE.DENIED', 'PAYMENT.CAPTURE.REVERSED', 'CUSTOMER.DISPUTE.CREATED'].map((name) => ({ name })) });
    if (req.url === '/v1/notifications/verify-webhook-signature')
      return send({ verification_status: JSON.parse(body).transmission_sig === 'good' ? 'SUCCESS' : 'FAILURE' });
    res.statusCode = 404; res.end('{}');
  });
});

let db: pg.Pool; let app: any; let srv: any; let offerId: string; let affOfferId: string;
const key = () => randomBytes(12).toString('hex');
const addr = { name: 'A Buyer', line1: '1 Main St', city: 'Austin', postalCode: '73301', country: 'US' };

beforeAll(async () => {
  await new Promise<void>((r) => mock.listen(0, '127.0.0.1', () => r()));
  const port = (mock.address() as { port: number }).port;
  Object.assign(process.env, {
    NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000',
    PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_WEBHOOK_ID: 'wh', PAYPAL_API_BASE: `http://127.0.0.1:${port}`, DROPSHIPPING_ENABLED: 'false',
  });
  const { migrate, seed } = await import('@gacp/db');
  const { createApp } = await import('../dist/main.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  const cat = (await db.query(`SELECT id FROM categories LIMIT 1`)).rows[0].id;
  const p = await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('desk-lamp','Desk lamp','physical',$1,'active','{}') RETURNING id`, [cat]);
  offerId = (await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, min_price, status, availability, source_merchant, source_product_id)
    VALUES ($1,'dropship','US','USD',50,10,40,'active','in_stock','supplier-x','lamp-1') RETURNING id`, [p.rows[0].id])).rows[0].id;
  affOfferId = (await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url)
    VALUES ($1,'affiliate','US','USD',45,'active','in_stock','m','lamp-a','https://m.example/p?tag=x') RETURNING id`, [p.rows[0].id])).rows[0].id;
  app = await createApp(); await app.init(); srv = app.getHttpServer();
});
afterAll(async () => { await app?.close(); await db?.end(); mock.close(); });

const order = (extra: Record<string, unknown> = {}) => ({ email: 'b@example.com', country: 'US', idempotencyKey: key(), items: [{ offerId, quantity: 2 }], shippingAddress: addr, ...extra });

describe('checkout gates', () => {
  it('quotes the order summary from the database (price, shipping, total)', async () => {
    const r = await request(srv).get(`/checkout/quote/${offerId}?country=US&qty=2`).expect(200);
    expect(r.body).toMatchObject({ title: 'Desk lamp', unitPrice: 50, quantity: 2, subtotal: 100, shipping: 10, tax: 0, total: 110, currency: 'USD', available: true });
    const gb = await request(srv).get(`/checkout/quote/${offerId}?country=GB&qty=1`).expect(200);
    expect(gb.body.available).toBe(false);
    await request(srv).get(`/checkout/quote/${affOfferId}`).expect(404);
  });
  it('is closed by default and says why', async () => {
    const r = await request(srv).get('/checkout/availability/US').expect(200);
    expect(r.body.available).toBe(false);
    expect(r.body.reasons).toContain('DROPSHIPPING_ENABLED is off');
    expect(r.body.reasons).toContain('direct sales not enabled for this country');
    await request(srv).post('/checkout/orders').send(order()).expect(409);
  });
  it('never routes Indian buyers to PayPal', async () => {
    const r = await request(srv).get('/checkout/availability/IN').expect(200);
    expect(r.body.provider).toBeNull();
  });
  it('opens only when every owner gate is confirmed', async () => {
    process.env.DROPSHIPPING_ENABLED = 'true';
    await db.query(`UPDATE countries SET direct_sales_enabled=true WHERE code='US'`);
    await db.query(`UPDATE system_settings SET value=$1 WHERE key='direct_sale_readiness'`, [JSON.stringify({ supplierOrderingVerified: true, returnResponsibilityEstablished: true, taxRequirementsAddressed: true, fundingLimitsConfigured: true, maxOrderValueUsd: 500 })]);
    const r = await request(srv).get('/checkout/availability/US').expect(200);
    expect(r.body).toMatchObject({ available: true, provider: 'paypal', mode: 'sandbox' });
  });
  it('refuses affiliate offers and orders over the owner limit', async () => {
    await request(srv).post('/checkout/orders').send(order({ items: [{ offerId: affOfferId, quantity: 1 }] })).expect(409);
    await request(srv).post('/checkout/orders').send(order({ items: [{ offerId, quantity: 20 }] })).expect(409);
  });
});

describe('order line cost (owner item 15: contribution margin per order)', () => {
  it('records fixed costs plus the percentage costs of the price paid, and nothing without a breakdown', async () => {
    const { unitCost } = await import('../dist/checkout.controller.js');
    const cb = { fixed: { supplierCost: 6, shipping: 4, packaging: 0.5, paymentFixedFee: 0.3, dutiesAndTaxes: 0 },
      rates: { paymentProcessingRate: 0.044, fxRate: 0.03, returnProvisionRate: 0.03, replacementProvisionRate: 0.01, riskReserveRate: 0.01 } };
    expect(unitCost(cb, 20)).toBe(13.28); // 10.80 fixed + 20 x 12.4%
    expect(unitCost(null, 20)).toBeNull();
  });
});

describe('PayPal flow', () => {
  let id: string;
  it('creates an order with server-side totals and an idempotent PayPal request', async () => {
    const body = order({ price: 0.01 }); // a client-supplied price is ignored
    const r = await request(srv).post('/checkout/orders').send(body).expect(201);
    expect(r.body).toMatchObject({ total: 110, currency: 'USD', mode: 'sandbox' });
    expect(r.body.approveUrl).toContain('paypal.com');
    id = r.body.orderId;
    expect(seen.find((s) => s.path === '/v2/checkout/orders')?.requestId).toBe(`create-${body.idempotencyKey}`);
    const again = await request(srv).post('/checkout/orders').send(body).expect(201);
    expect(again.body).toMatchObject({ orderId: id, duplicate: true });
    const row = (await db.query(`SELECT status, paid_at, shipping_address_enc FROM orders WHERE id=$1`, [id])).rows[0];
    expect(row.status).toBe('payment_pending'); expect(row.paid_at).toBeNull();
    expect(row.shipping_address_enc).not.toContain('Main St'); // encrypted at rest
  });
  it('marks paid only from a matching server-side capture, then files a fulfilment action', async () => {
    const r = await request(srv).post(`/checkout/orders/${id}/capture`).expect(200);
    expect(r.body.status).toBe('paid');
    expect(seen.some((s) => s.path.endsWith('/capture') && s.requestId === `capture-${id}`)).toBe(true);
    const oa = await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key=$1`, [`order-paid:${id}`]);
    expect(oa.rowCount).toBe(1);
  });
  it('flags an amount mismatch instead of marking paid', async () => {
    const c = await request(srv).post('/checkout/orders').send(order()).expect(201);
    captureAmount = '1.00';
    const r = await request(srv).post(`/checkout/orders/${c.body.orderId}/capture`).expect(200);
    captureAmount = '110.00';
    expect(r.body.status).toBe('disputed');
    const row = (await db.query(`SELECT paid_at FROM orders WHERE id=$1`, [c.body.orderId])).rows[0];
    expect(row.paid_at).toBeNull();
  });
});

describe('PayPal webhooks', () => {
  let id: string;
  const ev = (sigOk: boolean, eid: string) => request(srv).post('/webhooks/paypal')
    .set({ 'paypal-transmission-sig': sigOk ? 'good' : 'bad', 'paypal-transmission-id': 't', 'paypal-transmission-time': 'now', 'paypal-auth-algo': 'SHA256withRSA', 'paypal-cert-url': 'https://api.paypal.com/cert' })
    .send({ id: eid, event_type: 'PAYMENT.CAPTURE.COMPLETED', resource: { id: 'CAP-WH', status: 'COMPLETED', custom_id: id, amount: { value: '110.00', currency_code: 'USD' } } });
  it('ignores events whose signature PayPal does not verify', async () => {
    id = (await request(srv).post('/checkout/orders').send(order()).expect(201)).body.orderId;
    const r = await ev(false, 'WH-1').expect(200);
    expect(r.body.ignored).toMatch(/not verified/);
    expect((await db.query(`SELECT status FROM orders WHERE id=$1`, [id])).rows[0].status).toBe('payment_pending');
  });
  it('a verified capture event marks the order paid; replays are ignored', async () => {
    await ev(true, 'WH-2').expect(200);
    expect((await db.query(`SELECT status FROM orders WHERE id=$1`, [id])).rows[0].status).toBe('paid');
    const r = await ev(true, 'WH-2').expect(200);
    expect(r.body.duplicate).toBe(true);
  });
});

describe('PayPal sandbox self-test', () => {
  it('checks auth, order creation and webhook registration without touching orders', async () => {
    const { sandboxSelfTest, paypalConfig } = await import('../dist/paypal.js');
    const before = (await db.query('SELECT count(*)::int n FROM orders')).rows[0].n;
    const ok = await sandboxSelfTest(paypalConfig(process.env, false), 'https://buysense.online');
    expect(ok.ok).toBe(true);
    const bad = await sandboxSelfTest(paypalConfig(process.env, false), 'https://other.example');
    expect(bad.steps.find((s: any) => s.step === 'webhook registered').ok).toBe(false);
    expect((await db.query('SELECT count(*)::int n FROM orders')).rows[0].n).toBe(before);
  });
});

describe('A38 referral discount and vouchers (owner decision 15 Dec)', () => {
  it('gives a new buyer 5% (max $5) with a friend\'s code, sends the discount to PayPal, and starts the referrer\'s wait when paid', async () => {
    const { ensureReferralCode } = await import('@gacp/db');
    const { code } = await ensureReferralCode(db, 'ref@example.com');
    const r = await request(srv).post('/checkout/orders').send(order({ email: 'new@example.com', referralCode: code.toLowerCase() })).expect(201);
    expect(r.body).toMatchObject({ total: 105, discount: 5 });
    expect(lastCreate.purchase_units[0].amount).toMatchObject({ value: '105.00', breakdown: { item_total: { value: '100.00' }, discount: { value: '5.00' } } });
    captureAmount = '105.00';
    expect((await request(srv).post(`/checkout/orders/${r.body.orderId}/capture`).expect(200)).body.status).toBe('paid');
    captureAmount = '110.00';
    const rw = (await db.query(`SELECT status, referrer_email FROM referral_rewards WHERE order_id=$1`, [r.body.orderId])).rows[0];
    expect(rw).toMatchObject({ status: 'waiting', referrer_email: 'ref@example.com' });
    // first order only, and never your own code
    const again = await request(srv).post('/checkout/orders').send(order({ email: 'new@example.com', referralCode: code })).expect(201);
    expect(again.body.discount).toBe(0); expect(again.body.discountNotes.join(' ')).toMatch(/first order/);
    const own = await request(srv).post('/checkout/orders').send(order({ email: 'ref@example.com', referralCode: code })).expect(201);
    expect(own.body.discount).toBe(0); expect(own.body.discountNotes.join(' ')).toMatch(/own referral code/);
  });
  it('caps a voucher at the margin floor and keeps the unused value', async () => {
    await db.query(`INSERT INTO vouchers (code, email, amount, currency_code, source, expires_at) VALUES ('VOUCHER30','v@example.com',30,'USD','referral', now() + interval '30 days')`);
    // 2 × $50 with a $40 minimum price: at most $20 can come off
    const r = await request(srv).post('/checkout/orders').send(order({ email: 'v@example.com', voucherCode: 'voucher30' })).expect(201);
    expect(r.body).toMatchObject({ total: 90, discount: 20 });
    const wrong = await request(srv).post('/checkout/orders').send(order({ email: 'other@example.com', voucherCode: 'VOUCHER30' })).expect(201);
    expect(wrong.body.discount).toBe(0);
    captureAmount = '90.00';
    expect((await request(srv).post(`/checkout/orders/${r.body.orderId}/capture`).expect(200)).body.status).toBe('paid');
    await request(srv).post(`/checkout/orders/${r.body.orderId}/capture`).expect(200); // repeat capture does not spend twice
    captureAmount = '110.00';
    const v = (await db.query(`SELECT amount::float amount, status FROM vouchers WHERE code='VOUCHER30'`)).rows[0];
    expect(v).toEqual({ amount: 10, status: 'active' });
  });
});
