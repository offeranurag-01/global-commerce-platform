/** BuySense's own affiliate programme (owner 24 Dec 2026): sign-up, links, crediting a paid order, WhatsApp sales, payouts. PayPal is a local stand-in. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import nodeHttp from 'node:http';
import { randomBytes } from 'node:crypto';

let captureAmount = '0.00';
const mock = nodeHttp.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c));
  req.on('end', () => {
    const send = (o: unknown) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    if (req.url === '/v1/oauth2/token') return send({ access_token: 'tok', expires_in: 3600 });
    if (req.url === '/v2/checkout/orders') return send({ id: 'PP-' + JSON.parse(body).purchase_units[0].custom_id, status: 'PAYER_ACTION_REQUIRED', links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/x' }] });
    if (req.url?.endsWith('/capture')) return send({ id: 'x', status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'CAP-' + randomBytes(4).toString('hex'), status: 'COMPLETED', amount: { value: captureAmount, currency_code: 'USD' } }] } }] });
    res.statusCode = 404; res.end('{}');
  });
});
let db: pg.Pool; let app: any; let http: any; let offerId: string; let noCostId: string; let core: any; let matureAffiliateSales: any;
const sent: any[] = []; const auth: Record<string, string> = {};
const addr = { name: 'A Buyer', line1: '1 Main St', city: 'Austin', postalCode: '73301', country: 'US' };

beforeAll(async () => {
  await new Promise<void>((r) => mock.listen(0, '127.0.0.1', () => r()));
  Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000', AUTH_RATE_LIMIT_PER_MINUTE: '10000',
    PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_WEBHOOK_ID: 'wh', PAYPAL_API_BASE: `http://127.0.0.1:${(mock.address() as { port: number }).port}`, DROPSHIPPING_ENABLED: 'true',
    SMTP_USER: 'info@example.test', SMTP_PASSWORD: 'not-a-real-password' });
  const dbm = await import('@gacp/db'); core = await import('@gacp/core'); matureAffiliateSales = dbm.matureAffiliateSales;
  const { createApp } = await import('../dist/main.js'); const { totp, hashPassword } = await import('../dist/security.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await dbm.migrate(db); await dbm.seed(db);
  dbm.setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
  await db.query(`UPDATE countries SET direct_sales_enabled=true WHERE code='US'`);
  await db.query(`UPDATE system_settings SET value=$1 WHERE key='direct_sale_readiness'`, [JSON.stringify({ supplierOrderingVerified: true, returnResponsibilityEstablished: true, taxRequirementsAddressed: true, fundingLimitsConfigured: true, maxOrderValueUsd: 500 })]);
  const cat = (await db.query(`SELECT id FROM categories LIMIT 1`)).rows[0].id;
  const mk = async (slug: string, cost: unknown, model = 'dropship') => {
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ($1,$2,'physical',$3,'active','{}') RETURNING id`, [slug, `Item ${slug}`, cat])).rows[0].id;
    return (await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, min_price, status, availability, source_merchant, source_product_id, cost_breakdown, tracked_url)
      VALUES ($1,$2,'US','USD',20,0,15,'active','in_stock','supplier-x',$3,$4,$5) RETURNING id`, [p, model, slug, cost ? JSON.stringify(cost) : null, model === 'affiliate' ? 'https://m.example/?tag=x' : null])).rows[0].id;
  };
  // Cost of one: 10.80 fixed + 12.4% of 20 = 13.28, so the margin is 6.72 and half is 3.36.
  offerId = await mk('lamp', { fixed: { supplierCost: 6, shipping: 4, packaging: 0.5, paymentFixedFee: 0.3, dutiesAndTaxes: 0 }, rates: { paymentProcessingRate: 0.044, fxRate: 0.03, returnProvisionRate: 0.03, replacementProvisionRate: 0.01, riskReserveRate: 0.01 } });
  noCostId = await mk('mystery', null); await mk('partner-item', null, 'affiliate');
  app = await createApp(); await app.init(); http = app.getHttpServer();
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner@example.test',$1,true)`, [await hashPassword('owner password long enough')]);
  const login = await request(http).post('/auth/login').send({ email: 'owner@example.test', password: 'owner password long enough' });
  auth.Authorization = `Bearer ${login.body.token}`;
  const e = await request(http).post('/auth/mfa/enrol').set(auth);
  await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
});
afterAll(async () => { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; await app?.close(); await db?.end(); mock.close(); });

const join = (over: Record<string, unknown> = {}) => request(http).post('/affiliates').send({ name: 'Meera Creator', email: 'meera@creators.test', country: 'IN', channel: 'Instagram', acceptTerms: true, termsVersion: core.AFFILIATE_TERMS.version, ...over });
const buy = async (over: Record<string, unknown> = {}, amount = '20.00') => {
  const r = await request(http).post('/checkout/orders').send({ email: 'buyer@shop.test', country: 'US', idempotencyKey: randomBytes(12).toString('hex'), items: [{ offerId, quantity: 1 }], shippingAddress: addr, ...over }).expect(201);
  captureAmount = amount; const c = await request(http).post(`/checkout/orders/${r.body.orderId}/capture`).expect(200);
  expect(c.body.status).toBe('paid'); return { id: r.body.orderId as string, total: r.body.total as number };
};
const sale = async (orderId: string) => (await db.query(`SELECT id, commission::float commission, sale_amount::float sale, status, note FROM affiliate_sales WHERE order_id=$1`, [orderId])).rows[0];
let code = ''; let token = '';

describe('joining', () => {
  it('needs accepted current terms and a real name; gives a code at once and emails it', async () => {
    await join({ acceptTerms: false }).expect(400); await join({ termsVersion: 'old' }).expect(400); await join({ hp: 'bot' }).expect(400);
    await join({ name: 'Win at https://spam.test' }).expect(400);
    const r = await join().expect(201);
    ({ code, token } = r.body); expect(code).toMatch(core.AFFILIATE_CODE); expect(r.body.emailed).toBe(true);
    const m = sent.find((x) => x.to === 'meera@creators.test'); expect(m.text).toContain(code); expect(m.text).toContain(`/affiliates/me#t=${token}`); expect(m.text).toContain(core.AFFILIATE_RATES[0]);
  });
  it('refuses a country we do not work with and says why', async () => {
    const r = await join({ email: 'no@creators.test', country: 'PK' }).expect(400);
    expect(r.body.message).toMatch(/choose your country/i);
    expect((await db.query(`SELECT 1 FROM affiliate_accounts WHERE email='no@creators.test'`)).rowCount).toBe(0);
  });

  it('a repeat never shows the code or sends a second email within the hour', async () => {
    const before = sent.length; const r = await join().expect(201);
    expect(r.body).toEqual({ ok: true, alreadyRegistered: true }); expect(sent.length).toBe(before);
  });
  it('lists only our own items with a known margin, never partner-store items', async () => {
    const r = await request(http).get('/affiliates/products?country=US').expect(200);
    expect(r.body.products).toEqual([{ slug: 'lamp', title: 'Item lamp', price: 20, currency: 'USD' }]); // public: never what an item earns (owner 24 Dec)
    expect((await request(http).get('/affiliates/products?country=GB').expect(200)).body.products).toEqual([]);
  });
});

describe('crediting a paid order', () => {
  it('half of our margin, only after payment, once, and the buyer pays the same price', async () => {
    const r = await request(http).post('/checkout/orders').send({ email: 'b1@shop.test', country: 'US', idempotencyKey: randomBytes(12).toString('hex'), items: [{ offerId, quantity: 2 }], shippingAddress: addr, affiliateCode: code.toLowerCase() }).expect(201);
    expect(r.body.total).toBe(40); expect(await sale(r.body.orderId)).toBeUndefined();
    captureAmount = '40.00'; await request(http).post(`/checkout/orders/${r.body.orderId}/capture`).expect(200); await request(http).post(`/checkout/orders/${r.body.orderId}/capture`).expect(200);
    expect(await sale(r.body.orderId)).toMatchObject({ commission: 6.72, sale: 40, status: 'waiting' });
  });
  it('no credit for an unknown code, one\'s own order, or a refer-a-friend order', async () => {
    expect(await sale((await buy({ affiliateCode: 'ZZZZZZZZ' })).id)).toBeUndefined();
    expect(await sale((await buy({ affiliateCode: code, email: 'Meera@Creators.test' })).id)).toBeUndefined();
    await db.query(`INSERT INTO referral_codes (code, email) VALUES ('FRIEND22','friend@x.test')`);
    const o = await request(http).post('/checkout/orders').send({ email: 'new@shop.test', country: 'US', idempotencyKey: randomBytes(12).toString('hex'), items: [{ offerId, quantity: 1 }], shippingAddress: addr, affiliateCode: code, referralCode: 'FRIEND22' }).expect(201);
    expect(o.body.total).toBe(19); expect((await db.query(`SELECT affiliate_code, referral_code FROM orders WHERE id=$1`, [o.body.orderId])).rows[0]).toEqual({ affiliate_code: null, referral_code: 'FRIEND22' });
  });
  it('leaves the amount empty when our cost is unknown; the owner sets it once', async () => {
    const s = await sale((await buy({ affiliateCode: code, items: [{ offerId: noCostId, quantity: 1 }] })).id);
    expect(s).toMatchObject({ commission: null, status: 'waiting' });
    await request(http).post(`/admin/affiliates/sales/${s.id}/amount`).set(auth).send({ amount: 21 }).expect(400);
    await request(http).post(`/admin/affiliates/sales/${s.id}/amount`).set(auth).send({ amount: 1.5 }).expect(200);
    await request(http).post(`/admin/affiliates/sales/${s.id}/amount`).set(auth).send({ amount: 2 }).expect(400);
  });
});

describe('WhatsApp sales and payouts', () => {
  const today = new Date(Date.now() + 5.5 * 3600_000).toISOString().slice(0, 10);
  it('records a paid studio order at 5%, once per payment reference, never before the money arrived', async () => {
    const body = { code, item: 'Dwarf jade bonsai', amount: 880, reference: 'UPI-TEST-1', receivedOn: today };
    await request(http).post('/admin/affiliates/sales').send(body).expect(401);
    const r = await request(http).post('/admin/affiliates/sales').set(auth).send(body).expect(201); expect(r.body.commission).toBe(44);
    await request(http).post('/admin/affiliates/sales').set(auth).send({ ...body, reference: 'upi-test-1' }).expect(400);
    await request(http).post('/admin/affiliates/sales').set(auth).send({ ...body, reference: 'UPI-TEST-2', receivedOn: '2999-01-01' }).expect(400);
  });
  it('powders: empty until the rates are set in Admin, then a flat share for jars and for bulk; rates only for people who joined', async () => {
    const add = async (kind: string, amount: number, reference: string) => { const r = await request(http).post('/admin/affiliates/sales').set(auth).send({ code, item: 'Test powder', amount, kind, reference, receivedOn: today }).expect(201); ids.push(r.body.id); return r.body.commission; };
    const ids: string[] = [];
    expect(await add('jar', 200, 'UPI-P-1')).toBeNull();
    await request(http).post('/admin/affiliates/powder-rates').send({ jar: 4, bulk: 3 }).expect(401);
    await request(http).post('/admin/affiliates/powder-rates').set(auth).send({ jar: 40, bulk: 3 }).expect(400);
    await request(http).post('/admin/affiliates/powder-rates').set(auth).send({ jar: 4, bulk: 3 }).expect(200);
    expect(await add('jar', 200, 'UPI-P-2')).toBe(8); expect(await add('bulk', 5000, 'UPI-P-3')).toBe(150);
    const me = await request(http).post('/affiliates/me').send({ token }).expect(200);
    expect(me.body.powderRates).toEqual({ jar: 0.04, bulk: 0.03 }); expect(me.body.rates.at(-1)).toMatch(/^Powders: 4% .* 3% on bulk/);
    expect(JSON.stringify((await request(http).get('/affiliates/products')).body)).not.toMatch(/powder|rate/i);
    await request(http).post('/admin/affiliates/sales').set(auth).send({ code, item: 'Test', amount: 10, kind: 'other', reference: 'UPI-P-4', receivedOn: today }).expect(400);
    await db.query(`DELETE FROM affiliate_sales WHERE id = ANY($1::uuid[])`, [ids]); await db.query(`DELETE FROM system_settings WHERE key='affiliate_powder_rates'`);
  });
  it('is due only after 30 days, a refund cancels it, and only a due commission can be marked paid', async () => {
    const good = await buy({ affiliateCode: code }); const refunded = await buy({ affiliateCode: code });
    const s = await sale(good.id);
    await request(http).post(`/admin/affiliates/sales/${s.id}/paid`).set(auth).send({ reference: 'PAY-1' }).expect(400);
    await matureAffiliateSales(db, new Date(Date.now() + 29 * 86400_000)); expect((await sale(good.id)).status).toBe('waiting');
    await db.query(`UPDATE orders SET status='refunded' WHERE id=$1`, [refunded.id]);
    const m = await matureAffiliateSales(db, new Date(Date.now() + 31 * 86400_000)); expect(m).toMatchObject({ voided: 1 });
    expect((await sale(refunded.id)).status).toBe('void'); expect((await sale(good.id)).status).toBe('due');
    expect((await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key LIKE 'affiliate-due-%' AND status='open'`)).rowCount).toBe(1);
    await request(http).post(`/admin/affiliates/sales/${s.id}/paid`).set(auth).send({ reference: 'PAY-1' }).expect(200);
    await request(http).post(`/admin/affiliates/sales/${s.id}/paid`).set(auth).send({ reference: 'PAY-1' }).expect(400);
    // refunded after it became due, before the nightly check: still refused
    const late = (await db.query(`SELECT s.id, s.order_id FROM affiliate_sales s WHERE s.status='due' AND s.order_id IS NOT NULL LIMIT 1`)).rows[0];
    await db.query(`UPDATE orders SET status='refunded' WHERE id=$1`, [late.order_id]);
    await request(http).post(`/admin/affiliates/sales/${late.id}/paid`).set(auth).send({ reference: 'PAY-2' }).expect(400);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='affiliate_commission_paid'`)).rows[0].n).toBe(1);
  });
});

describe('results and admin', () => {
  it('counts visits, shows the affiliate their own sales without customer details, and refuses a wrong key', async () => {
    const browser = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile' };
    await request(http).post('/affiliates/visit').set(browser).send({ code }).expect(204);
    await request(http).post('/affiliates/visit').set('user-agent', 'Googlebot/2.1').send({ code }).expect(204); await request(http).post('/affiliates/visit').send({ code }).expect(204);
    await request(http).post('/affiliates/visit').send({ code: 'nope' }).expect(204);
    await request(http).post('/affiliates/me').send({ token: 'a'.repeat(48) }).expect(404);
    const r = await request(http).post('/affiliates/me').send({ token }).expect(200);
    expect(r.body).toMatchObject({ code, visits: 1, visitDays: [{ visits: 1 }] }); expect(r.body.sales.length).toBeGreaterThan(2);
    // the rates and per-item earnings are only here, for someone who joined; no Indian items, so the US list
    expect(r.body).toMatchObject({ rates: core.AFFILIATE_RATES, country: 'US', products: [{ slug: 'lamp', earn: 3.36 }] });
    expect(JSON.stringify(r.body)).not.toMatch(/shop\.test|UPI-TEST|Main St/);
  });
  it('tracks each first step on its own: link copied, post, real visitor', async () => {
    const browser = { 'user-agent': 'Mozilla/5.0 (Linux; Android 14) Chrome/130 Mobile' };
    const progress = (body: object) => request(http).post('/affiliates/progress').send(body);
    const mine = async () => (await request(http).post('/affiliates/me').send({ token }).expect(200)).body.progress;
    expect(await mine()).toEqual({ copiedAt: null, postUrl: null, postChecked: false, realVisitors: 0 });
    // Only the affiliate can report a step, and a post must be a public address on another site.
    await progress({ copied: true }).expect(401); await progress({ token: 'a'.repeat(48), copied: true }).expect(404); await progress({ token }).expect(400);
    for (const postUrl of ['javascript:alert(1)', 'https://buysense.online/p/x', 'https://www.buysense.online/', 'http://localhost/x', 'https://user:pw@site.com/x', 'my post']) await progress({ token, postUrl }).expect(400);
    await progress({ token, copied: true }).expect(200); const first = (await mine()).copiedAt; await progress({ token, copied: true }).expect(200); expect((await mine()).copiedAt).toBe(first);
    await progress({ token, postUrl: 'https://www.instagram.com/p/typo' }).expect(200); await progress({ token, postUrl: 'https://www.instagram.com/p/abc' }).expect(200);
    // A real visitor: not a bot, not someone signed in to Admin, and never more than the clicks.
    const real = (h: object) => request(http).post('/affiliates/visit').set(h).send({ code, real: true }).expect(204);
    await real({ 'user-agent': 'Googlebot/2.1' }); await real({ ...browser, ...auth }); expect((await mine()).realVisitors).toBe(0);
    await real(browser); await real(browser); expect((await mine()).realVisitors).toBe(1);
    // Admin opens the post. A wrong link can be cleared; a confirmed post is final.
    const get = async () => (await request(http).get('/admin/affiliates').set(auth).expect(200)).body;
    const d = await get(); expect(d.stages).toEqual({ joined: 1, copied: 1, posted: 1, post_checked: 0, real_visitor: 1, sale: 1 });
    expect(d.accounts[0]).toMatchObject({ real_visitors: 1, first_post_url: 'https://www.instagram.com/p/abc' });
    const check = (body: object) => request(http).post(`/admin/affiliates/${d.accounts[0].id}/first-post`).set(auth).send(body);
    await request(http).post(`/admin/affiliates/${d.accounts[0].id}/first-post`).send({ url: 'https://www.instagram.com/p/abc', live: true }).expect(401);
    await check({ url: 'https://www.instagram.com/p/typo', live: true }).expect(400);
    await check({ url: 'https://www.instagram.com/p/abc', live: false }).expect(200); expect((await mine()).postUrl).toBeNull();
    await progress({ token, postUrl: 'https://www.instagram.com/p/new' }).expect(200); await check({ url: 'https://www.instagram.com/p/new', live: true }).expect(200);
    await progress({ token, postUrl: 'https://www.instagram.com/p/other' }).expect(400);
    expect(await mine()).toMatchObject({ postUrl: 'https://www.instagram.com/p/new', postChecked: true }); expect((await get()).stages.post_checked).toBe(1);
  });
  it('better terms for the first to join: only once set, only for 90 days from the confirmed post, plants in India only', async () => {
    // Test figures, not the owner's. Meera's first post was confirmed in the test above.
    const id = (await db.query(`SELECT id FROM affiliate_accounts WHERE code=$1`, [code])).rows[0].id; const undo: string[] = [];
    const admin = (path: string, body: object) => request(http).post(`/admin/affiliates/${path}`).set(auth).send(body);
    const plant = async (reference: string, receivedOn: string, over: object = {}) => { const r = await admin('sales', { code, item: 'Jade plant', amount: 1000, reference, receivedOn, ...over }).expect(201); undo.push(r.body.id); return r.body.commission; };
    const me = async () => (await request(http).post('/affiliates/me').send({ token }).expect(200)).body;
    const open = async () => (await request(http).get('/affiliates/products')).body;
    const ist = (d: number) => new Date(Date.now() + 5.5 * 3600_000 - d * 86400_000).toISOString().slice(0, 10);
    expect((await me()).better).toBeNull(); expect((await open()).firstPlacesOpen).toBe(false); expect(await plant('UPI-F-0', ist(0))).toBe(50);
    await request(http).post('/admin/affiliates/founding-rates').send({ share: 80, plants: 8 }).expect(401);
    await admin('founding-rates', { share: 100, plants: 8 }).expect(400); await admin('founding-rates', { share: 80, plants: 10 }).expect(400);
    await admin('founding-rates', { share: 80, plants: 8 }).expect(200);
    const pub = await open(); expect(pub.firstPlacesOpen).toBe(true); expect(JSON.stringify(pub)).not.toMatch(/share|rate|%/i);
    // Margin on one lamp is 6.72.
    expect(await me()).toMatchObject({ better: { active: true }, studioRate: 0.08, products: [{ slug: 'lamp', earn: 5.37 }] });
    const o = await buy({ affiliateCode: code }); const s = await sale(o.id); expect(s.commission).toBe(5.37); undo.push(s.id);
    expect(await plant('UPI-F-1', ist(0))).toBe(80); expect(await plant('UPI-F-2', ist(0), { abroad: true })).toBe(50); expect(await plant('UPI-F-3', ist(0), { currency: 'USD' })).toBe(50); expect(await plant('UPI-F-4', ist(2))).toBe(50); // before the post
    // Day 90 still counts, day 91 does not.
    await db.query(`UPDATE affiliate_accounts SET first_post_checked_at=now() - interval '89 days' WHERE id=$1`, [id]); expect(await plant('UPI-F-5', ist(0))).toBe(80);
    await db.query(`UPDATE affiliate_accounts SET first_post_checked_at=now() - interval '90 days' WHERE id=$1`, [id]); expect(await plant('UPI-F-6', ist(0))).toBe(50); expect(await me()).toMatchObject({ better: null, studioRate: 0.05, products: [{ earn: 3.36 }] });
    // Without a confirmed post nothing has started; the 101st to join never gets it.
    await db.query(`UPDATE affiliate_accounts SET first_post_checked_at=NULL WHERE id=$1`, [id]); expect(await plant('UPI-F-7', ist(0))).toBe(50); expect((await me()).better).toMatchObject({ active: false, endsOn: null });
    await db.query(`UPDATE affiliate_accounts SET first_post_checked_at=now() WHERE id=$1`, [id]);
    await db.query(`INSERT INTO affiliate_accounts (code, stats_token, name, email, terms_version, created_at) SELECT 'ZZZZZ'||translate(lpad(n::text,3,'0'),'01','XY'), 'early'||n, 'Early', 'early'||n||'@creators.test', 'x', now() - interval '1 year' FROM generate_series(1,100) n`);
    expect((await me()).better).toBeNull(); expect((await open()).firstPlacesOpen).toBe(false); expect(await plant('UPI-F-8', ist(0))).toBe(50);
    await db.query(`DELETE FROM affiliate_accounts WHERE stats_token LIKE 'early%'`); await db.query(`DELETE FROM affiliate_sales WHERE id = ANY($1::uuid[])`, [undo]); await db.query(`DELETE FROM system_settings WHERE key='affiliate_founding_rates'`);
  });
  it('admin sees real counts; a suspended code earns nothing', async () => {
    await request(http).get('/admin/affiliates').expect(401);
    const r = await request(http).get('/admin/affiliates').set(auth).expect(200);
    expect(r.body.counts).toMatchObject({ total: 1, last_24h: 1, with_visits: 1, visits: 1, visits_today: 1 });
    const paid = Number((await db.query(`SELECT sum(commission) n FROM affiliate_sales WHERE status='paid'`)).rows[0].n);
    const a = r.body.accounts[0]; expect(a).toMatchObject({ code, email: 'meera@creators.test', visits: 1, visits_7d: 1 });
    expect(a.money.find((m: any) => m.currency === 'USD').paid).toBeCloseTo(paid, 2); expect(a.money.find((m: any) => m.currency === 'INR')).toEqual({ currency: 'INR', waiting: 0, due: 44, paid: 0 });
    expect((await request(http).get('/admin/affiliates?q=MEERA').set(auth).expect(200)).body.matching).toBe(1);
    expect((await request(http).get('/admin/affiliates?q=100%25').set(auth).expect(200)).body.accounts).toEqual([]);
    await request(http).get(`/admin/affiliates/${a.id}`).expect(401); await request(http).get('/admin/affiliates/nope').set(auth).expect(404);
    const one = (await request(http).get(`/admin/affiliates/${a.id}`).set(auth).expect(200)).body;
    expect(one).toMatchObject({ channel: 'Instagram', visitDays: [{ visits: 1 }] }); expect(one.sales.some((s: any) => s.payout_reference === 'PAY-1' && s.paid_at)).toBe(true); expect(one).not.toHaveProperty('stats_token');
    await request(http).post(`/admin/affiliates/${r.body.accounts[0].id}/suspend`).set(auth).send({ note: 'test' }).expect(200);
    expect(await sale((await buy({ affiliateCode: code })).id)).toBeUndefined();
    // Owner 24 Dec: remove for good. The code stops earning; recorded sales stay; removal can't be undone from here.
    const before = Number((await db.query(`SELECT count(*) n FROM affiliate_sales WHERE affiliate_id=$1`, [a.id])).rows[0].n);
    await request(http).post(`/admin/affiliates/${a.id}/remove`).set(auth).send({ note: 'no' }).expect(400);
    await request(http).post(`/admin/affiliates/${a.id}/remove`).set(auth).send({ note: 'broke the rules' }).expect(200);
    expect((await db.query(`SELECT status, status_note FROM affiliate_accounts WHERE id=$1`, [a.id])).rows[0]).toEqual({ status: 'removed', status_note: 'broke the rules' });
    await request(http).post(`/admin/affiliates/${a.id}/activate`).set(auth).send({}).expect(400);
    expect(await sale((await buy({ affiliateCode: code })).id)).toBeUndefined();
    expect(Number((await db.query(`SELECT count(*) n FROM affiliate_sales WHERE affiliate_id=$1`, [a.id])).rows[0].n)).toBe(before);
  });
});

describe('affiliate sign-up and sign-in on the account pages (owner 24 Dec 2026)', () => {
  const PW = 'a long enough password'; const BINA = 'bina@creators.test';
  const lastCode = (to: string) => { const all = sent.filter((x) => x.to === to && /code is: \d{6}/.test(x.text)); return all[all.length - 1].text.match(/code is: (\d{6})/)[1]; };
  const cookieOf = (r: any) => (r.headers['set-cookie'] as string[]).find((c) => c.startsWith('bsid='))!.split(';')[0]!;
  const form = (over: Record<string, unknown> = {}) => ({ name: 'Bina [x](https://spam.test) Blogger', email: BINA, password: PW, country: 'IN', registeringAs: 'affiliate', affiliateChannel: 'Blog', acceptAffiliateTerms: true, affiliateTermsVersion: core.AFFILIATE_TERMS.version, ...over });
  const signUp = async (over: Record<string, unknown> = {}) => { const f = form(over); const r = await request(http).post('/account/signup').send(f).expect(200);
    return request(http).post('/account/signup/verify').send({ challengeId: r.body.challengeId, code: lastCode(f.email as string) }).expect(200); };
  const signIn = async (email: string) => { const r = await request(http).post('/account/login').send({ email, password: PW }).expect(200);
    return request(http).post('/account/login/verify').send({ challengeId: r.body.challengeId, code: lastCode(email) }).expect(200); };
  let bina = '';

  it('needs the affiliate terms; no affiliate exists before the emailed code; then the panel opens', async () => {
    await request(http).post('/account/signup').send(form({ acceptAffiliateTerms: false })).expect(400);
    await request(http).post('/account/signup').send(form({ affiliateTermsVersion: 'old' })).expect(400);
    await request(http).post('/account/signup').send(form({ email: 'unproved@creators.test' })).expect(200);
    expect((await db.query(`SELECT 1 FROM affiliate_accounts WHERE email='unproved@creators.test'`)).rowCount).toBe(0);
    const v = await signUp(); expect(v.body.next).toBe('/affiliates/me');
    const mine = (await request(http).get('/affiliates/mine').set('Cookie', cookieOf(v)).expect(200)).body;
    expect(mine).toMatchObject({ isAffiliate: true, email: BINA, status: 'active', visits: 0, sales: [], totals: [] });
    expect(mine.name).not.toMatch(/https?:|\[|\]/); expect(mine).not.toHaveProperty('stats_token'); bina = mine.code;
    expect(sent.some((x) => x.to === BINA && x.text.includes(bina))).toBe(true);
    // Signed in, without the private key; their own visit is a click but not a real visitor.
    const own = { Cookie: cookieOf(v), 'user-agent': 'Mozilla/5.0 Chrome/130' };
    await request(http).post('/affiliates/progress').set(own).send({ copied: true }).expect(200);
    await request(http).post('/affiliates/visit').set(own).send({ code: bina }).expect(204); await request(http).post('/affiliates/visit').set(own).send({ code: bina, real: true }).expect(204);
    const again = (await request(http).get('/affiliates/mine').set('Cookie', cookieOf(v)).expect(200)).body; expect(again.visits).toBe(1); expect(again.progress).toMatchObject({ realVisitors: 0, postUrl: null }); expect(again.progress.copiedAt).toBeTruthy();
  });
  it('signs in later to the same panel; signed out or a plain customer sees no results and can join with one click', async () => {
    const back = await signIn(BINA); expect(back.body.next).toBe('/affiliates/me');
    expect((await request(http).get('/affiliates/mine').set('Cookie', cookieOf(back)).expect(200)).body.code).toBe(bina);
    await request(http).get('/affiliates/mine').expect(401); await request(http).post('/affiliates/mine').send({ acceptTerms: true, termsVersion: core.AFFILIATE_TERMS.version }).expect(401);
    const plain = cookieOf(await signUp({ email: 'shopper@creators.test', name: 'Plain Shopper', registeringAs: 'customer' }));
    expect((await request(http).get('/affiliates/mine').set('Cookie', plain).expect(200)).body).toEqual({ isAffiliate: false, email: 'shopper@creators.test' });
    await request(http).post('/affiliates/mine').set('Cookie', plain).send({ acceptTerms: false }).expect(400);
    expect((await request(http).post('/affiliates/mine').set('Cookie', plain).send({ acceptTerms: true, termsVersion: core.AFFILIATE_TERMS.version }).expect(200)).body).toMatchObject({ isAffiliate: true, name: 'Plain Shopper' });
  });
  it('someone who joined with the form keeps their code and sales, and stays removed, when they add a password', async () => {
    const v = await signUp({ email: 'meera@creators.test', name: 'Meera Creator' });
    await request(http).post('/affiliates/progress').set('Cookie', cookieOf(v)).send({ copied: true }).expect(404); // removed
    const mine = (await request(http).get('/affiliates/mine').set('Cookie', cookieOf(v)).expect(200)).body;
    expect(mine).toMatchObject({ code, status: 'removed' }); expect(mine.sales.length).toBeGreaterThan(2);
    const paid = mine.sales.find((s: any) => s.status === 'paid'); expect(paid.payout_reference).toBe('PAY-1');
    const wait = mine.sales.find((s: any) => s.status === 'waiting'); if (wait) expect(new Date(wait.due_on).getTime() - new Date(wait.received_at).getTime()).toBe(core.AFFILIATE_HOLD_DAYS * 86400_000);
    expect(mine.totals.every((t: any) => t.sale > 0)).toBe(true);
  });
  it('admin: what to pay now per affiliate, one payment for all of it, and the payment history on both sides', async () => {
    const rec = (reference: string, amount: number) => request(http).post('/admin/affiliates/sales').set(auth).send({ code: bina, item: 'Jade plant', amount, reference, receivedOn: '2026-01-05' }).expect(201);
    await rec('UPI-A1', 1000); await rec('UPI-A2', 500);
    await matureAffiliateSales(db, new Date());
    const before = (await request(http).get('/admin/affiliates').set(auth).expect(200)).body;
    const t = before.toPay.find((x: any) => x.code === bina); expect(t).toMatchObject({ email: BINA, currency: 'INR', sales: 2, amount: 75 });
    expect(before.accounts.find((a: any) => a.code === bina).has_login).toBe(true);
    const ov = (await request(http).get('/admin/overview').set(auth).expect(200)).body.affiliates; expect(ov.joined).toBe(before.counts.total); expect(ov.due.INR).toBeGreaterThanOrEqual(75);
    const pay = (over: Record<string, unknown> = {}) => request(http).post(`/admin/affiliates/${t.id}/payout`).set(auth).send({ currency: 'INR', amount: 75, reference: 'NEFT-9', ...over });
    await request(http).post(`/admin/affiliates/${t.id}/payout`).send({ currency: 'INR', amount: 75, reference: 'NEFT-9' }).expect(401);
    await pay({ amount: 70 }).expect(400); await pay({ reference: '' }).expect(400); await pay({ currency: 'USD' }).expect(400);
    expect((await db.query(`SELECT count(*)::int n FROM affiliate_sales WHERE payout_reference='NEFT-9'`)).rows[0].n).toBe(0); // a wrong amount changes nothing
    await pay().expect(200); await pay().expect(400);
    const after = (await request(http).get('/admin/affiliates').set(auth).expect(200)).body;
    expect(after.toPay.some((x: any) => x.code === bina)).toBe(false);
    expect(after.payouts[0]).toMatchObject({ code: bina, currency: 'INR', amount: 75, sales: 2, reference: 'NEFT-9' }); expect(after.payouts[0].paid_at).toBeTruthy();
    const mine = (await request(http).get('/affiliates/mine').set('Cookie', cookieOf(await signIn(BINA))).expect(200)).body;
    expect(mine.totals).toEqual([{ currency: 'INR', status: 'paid', sales: 2, sale: 1500, commission: 75 }]);
  });
});
