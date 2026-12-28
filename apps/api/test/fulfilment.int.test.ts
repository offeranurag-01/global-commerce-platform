/**
 * Direct sale, end to end on our side: a supplier-fed, priced offer → checkout (PayPal stand-in) → verified capture →
 * customer confirmation email → admin records the supplier order → tracking + shipped email → delivered → refund started.
 * PayPal itself and the supplier's own ordering are outside this test (sandbox self-test / owner places supplier orders).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import http from 'node:http';
import { randomBytes } from 'node:crypto';

const mock = http.createServer((req, res) => {
  let body = ''; req.on('data', (c) => (body += c));
  req.on('end', () => {
    const send = (o: unknown) => { res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
    if (req.url === '/v1/oauth2/token') return send({ access_token: 'tok', expires_in: 3600 });
    if (req.url === '/v2/checkout/orders') return send({ id: 'PP-' + randomBytes(4).toString('hex'), status: 'PAYER_ACTION_REQUIRED', links: [{ rel: 'payer-action', href: 'https://www.sandbox.paypal.com/checkoutnow?token=x' }] });
    if (req.url?.endsWith('/capture')) return send({ id: 'PP-E2E', status: 'COMPLETED', purchase_units: [{ payments: { captures: [{ id: 'CAP-' + randomBytes(4).toString('hex'), status: 'COMPLETED', amount: { value: '33.98', currency_code: 'USD' } }] } }] });
    res.statusCode = 404; res.end('{}');
  });
});

let db: pg.Pool; let app: any; let srv: any; let offerId: string; let supplierId: string; let token = '';
const sent: { to: string; subject: string; text: string }[] = [];

beforeAll(async () => {
  await new Promise<void>((r) => mock.listen(0, '127.0.0.1', () => r()));
  const port = (mock.address() as { port: number }).port;
  Object.assign(process.env, {
    NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000',
    PAYPAL_CLIENT_ID: 'id', PAYPAL_CLIENT_SECRET: 'secret', PAYPAL_WEBHOOK_ID: 'wh', PAYPAL_API_BASE: `http://127.0.0.1:${port}`, DROPSHIPPING_ENABLED: 'true',
    SMTP_USER: 'info@buysense.online', SMTP_PASSWORD: 'x',
  });
  const { migrate, seed, setMailTransportForTests } = await import('@gacp/db');
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; } }) as any);
  const { createApp } = await import('../dist/main.js');
  const { hashPassword, totp } = await import('../dist/security.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`UPDATE countries SET direct_sales_enabled=true WHERE code='US'`);
  await db.query(`UPDATE system_settings SET value='{"supplierOrderingVerified":true,"returnResponsibilityEstablished":true,"taxRequirementsAddressed":true,"fundingLimitsConfigured":true,"maxOrderValueUsd":200}' WHERE key='direct_sale_readiness'`);
  supplierId = (await db.query(`SELECT id FROM suppliers WHERE name='Printify'`)).rows[0].id;
  const cat = (await db.query(`SELECT id FROM categories WHERE name='Cookware'`)).rows[0].id;
  const p = await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('logo-mug','BuySense logo mug','physical',$1,'active','{}') RETURNING id`, [cat]);
  offerId = (await db.query(`INSERT INTO offers (product_id, model, supplier_id, country_code, currency_code, price, shipping_price, min_price, status, availability, source_merchant, source_product_id, destination_url)
    VALUES ($1,'print_on_demand',$2,'US','USD',14.99,5.79,12,'active','in_stock','Printify','printify:abc','https://printify.com/app/editor/abc') RETURNING id`, [p.rows[0].id, supplierId])).rows[0].id;
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner@example.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
  app = await createApp(); await app.init(); srv = app.getHttpServer();
  const l = await request(srv).post('/auth/login').send({ email: 'owner@example.test', password: 'correct horse battery staple' }).expect(200);
  token = l.body.token;
  const e = await request(srv).post('/auth/mfa/enrol').set('Authorization', `Bearer ${token}`).expect(200);
  await request(srv).post('/auth/mfa/verify').set('Authorization', `Bearer ${token}`).send({ code: totp(e.body.secret) }).expect(200);
});
afterAll(async () => { await app?.close(); await db?.end(); mock.close(); });

const admin = (m: 'get' | 'post', path: string) => (request(srv) as any)[m](path).set('Authorization', `Bearer ${token}`);

describe('direct sale end to end', () => {
  let orderId = ''; let soId = '';
  it('click-quality report splits clicks by reason, referrer and user agent', async () => {
    const off = (await db.query(`SELECT id FROM offers LIMIT 1`)).rows[0]?.id;
    if (off) await db.query(`INSERT INTO affiliate_clicks (offer_id, sub_id, referrer, is_bot, ua_class) VALUES ($1,'cq1','https://buysense.online/p/x?utm_source=fb',false,'mobile'),($1,'cq2',NULL,false,NULL),($1,'cq3',NULL,true,'googlebot')`, [off]);
    const r = await admin('get', '/admin/clicks/quality').expect(200);
    expect(Array.isArray(r.body.byReason)).toBe(true);
    if (off) expect(r.body.byReason.map((x: any) => x.reason)).toEqual(expect.arrayContaining(['from a BuySense page', 'bot or link checker']));
  });
  it('customer pays; order is paid only from the verified capture; confirmation email goes out', async () => {
    const c = await request(srv).post('/checkout/orders').send({ email: 'buyer@example.com', country: 'US', idempotencyKey: randomBytes(12).toString('hex'),
      items: [{ offerId, quantity: 2 }], shippingAddress: { name: 'A Buyer', line1: '1 Main St', city: 'Austin', postalCode: '73301', country: 'US' } }).expect(201);
    expect(c.body.total).toBe(35.77); // 2 × 14.99 + 5.79 delivery
    orderId = c.body.orderId;
    // PayPal stand-in captures a different amount → disputed, never paid
    const bad = await request(srv).post(`/checkout/orders/${orderId}/capture`).expect(200);
    expect(bad.body.status).toBe('disputed');
    expect(sent).toHaveLength(0);
  });

  it('a matching capture marks paid and emails the customer', async () => {
    const c = await request(srv).post('/checkout/orders').send({ email: 'buyer@example.com', country: 'US', idempotencyKey: randomBytes(12).toString('hex'),
      items: [{ offerId, quantity: 1 }], shippingAddress: { name: 'A Buyer', line1: '1 Main St', city: 'Austin', postalCode: '73301', country: 'US' } }).expect(201);
    orderId = c.body.orderId;
    await db.query(`UPDATE orders SET total=33.98 WHERE id=$1`, [orderId]); // align with the stand-in's fixed capture amount
    expect((await request(srv).post(`/checkout/orders/${orderId}/capture`).expect(200)).body.status).toBe('paid');
    expect(sent.at(-1)).toMatchObject({ to: 'buyer@example.com' });
    expect(sent.at(-1)!.subject).toMatch(/confirmed/);
    expect(sent.at(-1)!.text).toContain('BuySense logo mug');
  });

  it('admin sees it with the supplier item and can reveal the address (audited)', async () => {
    const list = await admin('get', '/admin/orders').expect(200);
    const o = list.body.find((x: any) => x.id === orderId);
    expect(o.lines[0]).toMatchObject({ supplier_name: 'Printify', source_product_id: 'printify:abc' });
    const a = await admin('get', `/admin/orders/${orderId}/address`).expect(200);
    expect(a.body.line1).toBe('1 Main St');
    expect((await db.query(`SELECT 1 FROM audit_logs WHERE action='order_address_view'`)).rowCount).toBe(1);
  });

  it('records the supplier order, then tracking emails the customer; then delivered; refund flow', async () => {
    await admin('post', `/admin/orders/${orderId}/tracking`).send({ supplierOrderId: '00000000-0000-0000-0000-000000000000', carrier: 'USPS', trackingNumber: '9400' }).expect(404);
    const so = await admin('post', `/admin/orders/${orderId}/supplier-order`).send({ supplierId, reference: 'PFY-123', cost: 10.82 }).expect(201);
    soId = so.body.supplierOrderId;
    expect((await db.query(`SELECT status FROM orders WHERE id=$1`, [orderId])).rows[0].status).toBe('forwarded');
    expect((await db.query(`SELECT status FROM owner_actions WHERE dedupe_key=$1`, [`order-paid:${orderId}`])).rows[0].status).toBe('done');
    const t = await admin('post', `/admin/orders/${orderId}/tracking`).send({ supplierOrderId: soId, carrier: 'USPS', trackingNumber: '9400111899223', trackingUrl: 'https://tools.usps.com/go/TrackConfirmAction?tLabels=9400111899223' }).expect(201);
    expect(t.body.email).toBe('sent');
    expect(sent.at(-1)!.text).toContain('9400111899223');
    expect((await db.query(`SELECT status, shipped_at FROM orders WHERE id=$1`, [orderId])).rows[0]).toMatchObject({ status: 'shipped' });
    await admin('post', `/admin/orders/${orderId}/status`).send({ status: 'cancelled' }).expect(400);
    await admin('post', `/admin/orders/${orderId}/status`).send({ status: 'delivered' }).expect(201);
    const r = await admin('post', `/admin/orders/${orderId}/status`).send({ status: 'refund_pending', note: 'damaged' }).expect(201);
    expect(r.body.note).toMatch(/PayPal/);
  });

  it('launch status lists every switch without exposing values', async () => {
    const r = await admin('get', '/admin/launch-status').expect(200);
    const items = r.body.checks.map((c: any) => `${c.ok ? 'Y' : 'N'} ${c.item}`);
    expect(items).toContain('Y DROPSHIPPING_ENABLED (supplier products import and can be sold)');
    expect(items).toContain('N AFFILIATE_ENABLED (affiliate products can go live)');
    expect(items.some((i: string) => i.startsWith('Y PayPal checkout: sandbox'))).toBe(true);
    expect(JSON.stringify(r.body)).not.toContain('secret');
  });
});

describe('newsletter, marketing approvals and growth (A36, A30-A39, A61)', () => {
  it('newsletter is double opt-in with one-click unsubscribe', async () => {
    expect((await request(srv).post('/newsletter').send({ email: 'reader@example.com' }).expect(200)).body.status).toBe('confirmation_sent');
    expect((await db.query(`SELECT count(*)::int n FROM marketing_consent`)).rows[0].n).toBe(0); // nothing until confirmed
    const mail = sent.find((m) => m.to === 'reader@example.com')!;
    const tok = /newsletter\/confirm\?token=([A-Za-z0-9_-]+)/.exec(mail.text)![1];
    await request(srv).get(`/newsletter/confirm?token=${tok}`).expect(200);
    const c = (await db.query(`SELECT status, stop_token FROM marketing_consent WHERE email='reader@example.com'`)).rows[0];
    expect(c.status).toBe('opted_in');
    await request(srv).post(`/newsletter/stop?token=${c.stop_token}`).expect(200);
    expect((await db.query(`SELECT status FROM marketing_consent WHERE email='reader@example.com'`)).rows[0].status).toBe('opted_out');
    await request(srv).get('/newsletter/confirm?token=nope-nope-nope-nope-nope').expect(404);
  });

  it('owner approves or rejects drafts; approval queues the publishing agent; setup lists missing keys', async () => {
    const id = (await db.query(`INSERT INTO social_posts (platform, content, disclosure_included, created_by) VALUES ('pinterest','{"text":"Hello","link":"https://x","title":"T","imageUrl":"https://i"}',true,'A30') RETURNING id`)).rows[0].id;
    await admin('post', `/admin/marketing/posts/${id}/approve`).send({ text: 'Edited text' }).expect(200);
    expect((await db.query(`SELECT status, content->>'text' t FROM social_posts WHERE id=$1`, [id])).rows[0]).toEqual({ status: 'approved', t: 'Edited text' });
    expect((await db.query(`SELECT agent_code FROM agent_tasks WHERE dedupe_key=$1`, [`publish:${id}`])).rows[0].agent_code).toBe('A34');
    const camp = (await db.query(`INSERT INTO campaigns (name, channel, kind, status, payload) VALUES ('Weekly','email','email','draft','{"subject":"s","text":"t"}') RETURNING id`)).rows[0].id;
    await admin('post', `/admin/marketing/campaigns/${camp}/reject`).send({}).expect(200);
    await admin('post', `/admin/marketing/campaigns/${camp}/approve`).send({}).expect(400); // rejected stays rejected
    const m = (await admin('get', '/admin/marketing').expect(200)).body;
    expect(m.adsDailyCapInr).toBe(100);
    // 28 Dec: a post booked days ahead stays listed (with its time) however many newer posts exist, so it can still be rejected.
    const later = (await db.query(`INSERT INTO social_posts (platform, content, disclosure_included, created_by, status, approved_at, scheduled_for, created_at)
      VALUES ('facebook','{"text":"Booked ahead"}',true,'A30','approved', now(), now() + interval '4 days', now() - interval '5 days') RETURNING id`)).rows[0].id;
    await db.query(`INSERT INTO social_posts (platform, content, disclosure_included, created_by, status, created_at)
      SELECT 'instagram', '{"text":"filler"}', true, 'A30', 'published', now() - (g || ' minutes')::interval FROM generate_series(1, 150) g`);
    const m2 = (await admin('get', '/admin/marketing').expect(200)).body;
    const booked = m2.posts.find((p: any) => p.id === later);
    expect(booked).toMatchObject({ status: 'approved' }); expect(booked.scheduled_for).toBeTruthy();
    expect(m.setup.find((s: any) => s.channel.startsWith('Meta ads')).ready).toBe(false);
    expect((await admin('get', '/admin/growth').expect(200)).body).toHaveProperty('targets');
  });

  it('homepage listing (empty search) puts the Growth Agent picks first', async () => {
    await db.query(`UPDATE products SET featured_rank=1 WHERE slug='logo-mug'`);
    const r = (await request(srv).get('/catalog/search').expect(200)).body;
    expect(r.results[0].slug).toBe('logo-mug');
  });
});

describe('product review (A09 flags, A10 no category)', () => {
  it('counts live product descriptions by length, without returning their text', async () => {
    const before = (await admin('get', '/admin/products/description-lengths').expect(200)).body;
    await db.query(`INSERT INTO products (slug, title, product_type, status, indexable, description) VALUES
      ('dl-short','Short','physical','active',true,'<p>Tiny&nbsp;text</p>'),
      ('dl-mid','Mid','physical','active',true,$1), ('dl-long','Long','physical','active',true,$2),
      ('dl-hidden','Hidden','physical','active',false,'x'), ('dl-draft','Draft','physical','pending',true,'x')`, ['m'.repeat(150), 'l'.repeat(400)]);
    await db.query(`INSERT INTO products (slug, title, product_type, status, indexable, is_synthetic, description) VALUES ('dl-synth','Synth','physical','active',true,true,'x')`);
    const r = (await admin('get', '/admin/products/description-lengths').expect(200)).body;
    expect(r.total - before.total).toBe(3);
    expect(r.buckets.under_120.products - before.buckets.under_120.products).toBe(1);
    expect(r.buckets['120_299'].products - before.buckets['120_299'].products).toBe(1);
    expect(r.buckets['300_plus'].products - before.buckets['300_plus'].products).toBe(1);
    expect(JSON.stringify(r)).not.toContain('Tiny');
    await request(srv).get('/admin/products/description-lengths').expect(401);
  });
  it('owner can approve a flagged product back to scoring, or remove it', async () => {
    const a = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance) VALUES ('knife-set','Knife set','physical','needs_review','{"legal":false,"safety":false,"flags":["weapons"]}') RETURNING id`)).rows[0].id;
    const b = (await db.query(`INSERT INTO products (slug, title, product_type, status, compliance) VALUES ('odd-thing','Odd thing','physical','needs_review','{}') RETURNING id`)).rows[0].id;
    const r = (await admin('get', '/admin/products/review').expect(200)).body;
    expect(r.needsReview.map((x: any) => x.slug).sort()).toEqual(['knife-set', 'odd-thing']);
    await admin('post', `/admin/products/${a}/review`).send({ decision: 'approve' }).expect(200);
    const p = (await db.query(`SELECT status, compliance FROM products WHERE id=$1`, [a])).rows[0];
    expect(p.status).toBe('pending'); expect(p.compliance).toMatchObject({ legal: true, safety: true, reviewedBy: 'owner' });
    await admin('post', `/admin/products/${b}/review`).send({ decision: 'reject' }).expect(200);
    expect((await db.query(`SELECT status FROM products WHERE id=$1`, [b])).rows[0].status).toBe('removed');
    await admin('post', `/admin/products/${b}/review`).send({ decision: 'approve' }).expect(404);
  });
});

describe('owner sandbox test purchase (rectification checklist 1)', () => {
  const body = (extra: Record<string, unknown> = {}) => ({ email: 'owner@example.test', country: 'US', idempotencyKey: randomBytes(12).toString('hex'),
    items: [{ offerId, quantity: 2 }], shippingAddress: { name: 'Test Buyer', line1: '1 Test St', city: 'Austin', postalCode: '73301', country: 'US' }, ...extra });
  it('shoppers cannot pay in production sandbox; the signed-in owner can, and the order is TEST, never fulfilled', async () => {
    const prev = process.env.NODE_ENV; process.env.NODE_ENV = 'production';
    try {
      await request(srv).post('/checkout/orders').send(body()).expect(409);
      await request(srv).post('/checkout/orders').send(body({ testMode: true })).expect(403);
      const r = await admin('post', '/checkout/orders').send(body({ testMode: true })).expect(201);
      expect(r.body).toMatchObject({ mode: 'sandbox', test: true });
      await db.query(`UPDATE orders SET total=33.98 WHERE id=$1`, [r.body.orderId]); // the PayPal stand-in always captures 33.98
      const cap = await request(srv).post(`/checkout/orders/${r.body.orderId}/capture`).expect(200);
      expect(cap.body.status).toBe('paid');
      const row = (await db.query(`SELECT is_synthetic, status FROM orders WHERE id=$1`, [r.body.orderId])).rows[0];
      expect(row).toMatchObject({ is_synthetic: true, status: 'paid' });
      expect((await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key=$1`, [`order-paid:${r.body.orderId}`])).rowCount).toBe(0);
    } finally { process.env.NODE_ENV = prev; }
  });
});

describe('Search Console via the owner\'s Google sign-in', () => {
  it('start needs the admin, redirects to Google with a state; callback stores the token encrypted; replays are refused', async () => {
    const tok = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
      res.setHeader('content-type', 'application/json');
      res.end(JSON.stringify(new URLSearchParams(b).get('code') === 'good' ? { access_token: 'at', refresh_token: 'rt-secret', expires_in: 3600 } : { error: 'invalid_grant' })); }); });
    await new Promise<void>((r) => tok.listen(0, '127.0.0.1', () => r()));
    Object.assign(process.env, { GOOGLE_OAUTH_CLIENT_ID: 'cid', GOOGLE_OAUTH_CLIENT_SECRET: 'csec', GOOGLE_OAUTH_TOKEN_URL: `http://127.0.0.1:${(tok.address() as any).port}/token` });
    try {
      await request(srv).get('/admin/gsc/oauth/start').expect(401);
      const s = await admin('get', '/admin/gsc/oauth/start').expect(302);
      const u = new URL(s.headers.location);
      expect(u.searchParams.get('scope')).toContain('webmasters');
      expect(u.searchParams.get('access_type')).toBe('offline');
      const state = u.searchParams.get('state')!;
      await request(srv).get(`/gsc/oauth/callback?code=good&state=wrong`).expect(400);
      const c = await request(srv).get(`/gsc/oauth/callback?code=good&state=${state}`).expect(302);
      expect(c.headers.location).toBe('/admin?gsc=connected');
      const v = (await db.query(`SELECT value FROM system_settings WHERE key='gsc_oauth'`)).rows[0].value;
      expect(JSON.stringify(v)).not.toContain('rt-secret');
      const { gscConfigFor } = await import('@gacp/db');
      expect((await gscConfigFor(db, process.env))?.oauth?.refreshToken).toBe('rt-secret');
      await request(srv).get(`/gsc/oauth/callback?code=good&state=${state}`).expect(400); // one-time state
    } finally { tok.close(); delete process.env.GOOGLE_OAUTH_CLIENT_ID; delete process.env.GOOGLE_OAUTH_CLIENT_SECRET; delete process.env.GOOGLE_OAUTH_TOKEN_URL; }
  });
});

describe('shop funnel counts (23 Dec)', () => {
  it('counts Buy now, checkout open and blocked by country without identifiers, and Admin reads them', async () => {
    await request(srv).post('/funnel/buy_now_click').send({ country: 'IN' }).expect(204);
    await request(srv).post('/funnel/checkout_blocked').send({ country: 'IN' }).expect(204);
    await request(srv).post('/funnel/checkout_open').send({ country: 'US' }).expect(204);
    await request(srv).post('/funnel/checkout_open').set('user-agent', 'Googlebot/2.1').send({ country: 'US' }).expect(204);
    await request(srv).post('/funnel/whatsapp_click').send({ country: 'AE' }).expect(204);
    await request(srv).post('/funnel/rfq_form_start').send({ country: 'NG' }).expect(204);
    await request(srv).post('/funnel/rfq_nonsense').send({}).expect(400);
    await request(srv).post('/funnel/paid').send({}).expect(400);
    const cols = (await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name='funnel_daily'`)).rows.map((r) => r.column_name).sort();
    expect(cols).toEqual(['country_code', 'day', 'n', 'step']);
    await db.query(`INSERT INTO search_history (query, country_code, results) VALUES ('yoga bands','US',3),('moringa powder','IN',0),('moringa powder','IN',0)`);
    const f = await admin('get', '/admin/funnel?days=7').expect(200);
    expect(f.body).toMatchObject({ days: 7, buyNowClicks: 1, checkoutOpens: 1, checkoutBlocked: 1, whatsappClicks: 1 });
    expect(f.body.checkoutBlockedByCountry).toEqual([{ country_code: 'IN', n: 1 }]);
    expect(f.body.zeroResultSearches[0]).toEqual({ query: 'moringa powder', n: 2 });
    expect(f.body.topSearches.map((s: { query: string }) => s.query)).toContain('yoga bands');
    // 24 Dec: real views (a person scrolled, tapped or stayed 5 s) sit beside the raw server count.
    await request(srv).post('/funnel/rfq_page_engaged').send({}).expect(204);
    await request(srv).post('/funnel/supplier_page_engaged').set('user-agent', 'HeadlessChrome/120').send({}).expect(204);
    await db.query(`INSERT INTO page_views_daily (day, path, source, country_code, views) VALUES (current_date, '/rfq/new', 'direct', '', 9)
      ON CONFLICT (day, path, source, country_code) DO UPDATE SET views = page_views_daily.views + 9`);
    const ev = await admin('get', '/admin/evidence?days=1').expect(200);
    expect(ev.body.realViews.find((r: { path: string }) => r.path === '/rfq/new')).toMatchObject({ engaged: 1 });
    expect(ev.body.realViews.find((r: { path: string }) => r.path === '/rfq/new').raw).toBeGreaterThanOrEqual(9);
    expect(ev.body.realViews.find((r: { path: string }) => r.path === '/supplier')).toMatchObject({ engaged: 0 });
  });
  it('reads one country\'s offers by feed and status, read-only', async () => {
    await admin('get', '/admin/feeds/offers?country=G1').expect(400);
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, status) VALUES ('gb-count-check','GB count check','physical','active') RETURNING id`)).rows[0].id;
    for (const [sid, st] of [['gb1', 'active'], ['gb2', 'stale']])
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, last_verified_at)
        VALUES ($1,'affiliate','GB','GBP',10,$2,'in_stock','gbshop',$3, now())`, [p, st, sid]);
    const r = await admin('get', '/admin/feeds/offers?country=gb').expect(200);
    const mine = r.body.filter((x: { feed: string }) => x.feed === '(no feed)');
    expect(mine.find((x: { status: string }) => x.status === 'active')).toMatchObject({ offers: 1, shown: 1, product_not_active: 0 });
    expect(mine.find((x: { status: string }) => x.status === 'stale')).toMatchObject({ offers: 1, shown: 0 });
  });
});
