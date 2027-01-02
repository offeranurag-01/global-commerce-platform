import { describe, it, expect, beforeAll, afterAll, vi } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';
process.env.LOGIN_LOCK_AFTER = '3';
process.env.FORM_RATE_LIMIT_PER_MINUTE = '1000';
process.env.MFA_LOCK_AFTER = '3';

const { migrate, seed, setMailTransportForTests } = await import('@gacp/db');
let adminToken = '';
const { createApp } = await import('../dist/main.js');
const { totp, hashPassword, verifyPassword, encrypt, decrypt, base32Encode } = await import('../dist/security.js');

let db: pg.Pool; let app: any; let http: any;
const EMAIL = 'owner@example.test', PW = 'correct horse battery staple';

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ($1,$2,true)`, [EMAIL, await hashPassword(PW)]);
  app = await createApp(); await app.init(); http = app.getHttpServer();
});
afterAll(async () => { await app?.close(); await db?.end(); });

describe('security primitives', () => {
  it('TOTP matches RFC 6238 test vector', () => {
    const secret = base32Encode(Buffer.from('12345678901234567890'));
    expect(totp(secret, 59_000)).toBe('287082');
    expect(totp(secret, 1111111109_000)).toBe('081804');
  });
  it('passwords hash/verify; encryption round-trips', async () => {
    const h = await hashPassword('another long password');
    expect(await verifyPassword('another long password', h)).toBe(true);
    expect(await verifyPassword('wrong', h)).toBe(false);
    expect(decrypt(encrypt('secret'))).toBe('secret');
  });
});

describe('admin auth with mandatory MFA', () => {
  let token = '';
  it('rejects bad credentials and logs the attempt', async () => {
    await request(http).post('/auth/login').send({ email: EMAIL, password: 'nope' }).expect(401);
    expect((await db.query(`SELECT 1 FROM audit_logs WHERE action='login_failed'`)).rowCount).toBe(1);
  });
  it('blocks admin API until MFA is enrolled and verified', async () => {
    const r = await request(http).post('/auth/login').send({ email: EMAIL, password: PW }).expect(200);
    expect(r.body.mfaEnrolmentRequired).toBe(true);
    token = r.body.token;
    await request(http).get('/admin/overview').set('Authorization', `Bearer ${token}`).expect(403);
    const e = await request(http).post('/auth/mfa/enrol').set('Authorization', `Bearer ${token}`).expect(200);
    await request(http).post('/auth/mfa/verify').set('Authorization', `Bearer ${token}`).send({ code: '000000' }).expect(401);
    await request(http).post('/auth/mfa/verify').set('Authorization', `Bearer ${token}`).send({ code: totp(e.body.secret) }).expect(200);
    adminToken = token;
  });
  it('overview returns real DB values (AC2)', async () => {
    const r = await request(http).get('/admin/overview').set('Authorization', `Bearer ${token}`).expect(200);
    expect(r.body.agents.totalAgents).toBe(64);
    expect(r.body.catalogue.unique_products).toBe(0);
    expect(r.body.finance.today.commissionsApproved).toEqual({});
  });
  it('lists 64 agents; run-now, pause, resume, schedule edit work and are audited', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const list = await request(http).get('/admin/agents').set(auth).expect(200);
    expect(list.body).toHaveLength(64);
    await request(http).post('/admin/agents/A52/run').set(auth).expect(202);
    expect((await db.query(`SELECT 1 FROM agent_tasks WHERE agent_code='A52' AND kind='run_now'`)).rowCount).toBe(1);
    await request(http).post('/admin/agents/A58/pause').set(auth).expect(200);
    expect((await db.query(`SELECT paused FROM agent_definitions WHERE code='A58'`)).rows[0].paused).toBe(true);
    await request(http).post('/admin/agents/A58/resume').set(auth).expect(200);
    await request(http).patch('/admin/agents/A58').set(auth).send({ schedule: 'not a cron' }).expect(400);
    await request(http).patch('/admin/agents/A58').set(auth).send({ schedule: '0 */3 * * *' }).expect(200);
    expect((await db.query(`SELECT schedule FROM agent_definitions WHERE code='A58'`)).rows[0].schedule).toBe('0 */3 * * *');
    await request(http).patch('/admin/agents/A58').set(auth).send({ permissions: ['catalog:write', 'payments:read'] }).expect(400);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action LIKE 'agent_%'`)).rows[0].n).toBeGreaterThanOrEqual(4);
  });
  it('emergency pause toggles', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    await request(http).post('/admin/emergency-pause').set(auth).send({ paused: true }).expect(200);
    expect((await db.query(`SELECT value FROM system_settings WHERE key='emergency_pause'`)).rows[0].value).toBe(true);
    await request(http).post('/admin/emergency-pause').set(auth).send({ paused: false }).expect(200);
  });
  it('owner action completion resumes the waiting agent (S22)', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const a = await db.query(`INSERT INTO owner_actions (kind, title, reason, service, continuation, created_by, dedupe_key) VALUES ('credentials','t','r','s','{"agent":"A19"}','test','k1') RETURNING id`);
    const r = await request(http).patch(`/admin/owner-actions/${a.rows[0].id}`).set(auth).send({ status: 'done' }).expect(200);
    expect(r.body.continued).toBe(true);
    expect((await db.query(`SELECT 1 FROM agent_tasks WHERE agent_code='A19' AND dedupe_key=$1`, [`owner-action-continue:${a.rows[0].id}`])).rowCount).toBe(1);
  });
  it('support inbox lists and updates enquiries, audited', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    const e = (await db.query(`INSERT INTO customer_enquiries (email, body) VALUES ('s@example.test','Please help with my order') RETURNING id`)).rows[0].id;
    const list = await request(http).get('/admin/support?status=open').set(auth).expect(200);
    expect(list.body.map((x: any) => x.id)).toContain(e);
    await request(http).get('/admin/support?status=nope').set(auth).expect(400);
    await request(http).patch(`/admin/support/${e}`).set(auth).send({ status: 'answered' }).expect(200);
    expect((await db.query(`SELECT status FROM customer_enquiries WHERE id=$1`, [e])).rows[0].status).toBe('answered');
    expect((await db.query(`SELECT 1 FROM audit_logs WHERE action='enquiry_status' AND subject_id=$1`, [e])).rowCount).toBe(1);
  });
  it('owner registers a programme, a link template and imports a commission report (A19, A47)', async () => {
    const auth = { Authorization: `Bearer ${token}` };
    await request(http).post('/admin/partners/programmes').set(auth).send({ name: 'x', kind: 'network', status: 'approved' }).expect(400);
    const { body: { id } } = await request(http).post('/admin/partners/programmes').set(auth).send({ name: 'Awin Test', kind: 'network', status: 'pending', payoutCurrency: 'GBP' }).expect(201);
    await request(http).post(`/admin/partners/programmes/${id}/templates`).set(auth).send({ template: 'https://www.awin1.com/c?id={publisherId}&ued={encodedUrl}', allowedHosts: ['acme.example'], publisherIdRef: 'DATABASE_URL' }).expect(400);
    await request(http).post(`/admin/partners/programmes/${id}/templates`).set(auth).send({ template: 'https://www.awin1.com/c?id={publisherId}&ued={encodedUrl}', allowedHosts: ['acme.example'], publisherIdRef: 'AFF_AWIN' }).expect(201);
    expect((await request(http).get(`/admin/partners/programmes/${id}/templates`).set(auth).expect(200)).body).toHaveLength(1);
    const csv = 'id,commissionStatus,commissionAmount,transactionDate\nT1,approved,4.5,2026-12-01\nT2,bogus,1,2026-12-01';
    await request(http).post(`/admin/partners/programmes/${id}/commissions`).set(auth).set('Content-Type', 'text/csv').send(csv).expect(400); // not approved yet
    await request(http).patch(`/admin/partners/programmes/${id}`).set(auth).send({ status: 'approved' }).expect(200);
    const r = await request(http).post(`/admin/partners/programmes/${id}/commissions`).set(auth).set('Content-Type', 'text/csv').send(csv).expect(201);
    expect(r.body).toMatchObject({ inserted: 1, rows: 1, errorCount: 1 });
    expect((await db.query(`SELECT currency_code FROM commissions WHERE network_transaction_id='T1'`)).rows[0].currency_code).toBe('GBP');
    const s = (await db.query(`SELECT value FROM system_settings WHERE key='satisfied_requirements'`)).rows[0].value;
    expect(s).toContain('commission report imported or network reporting API configured');
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action IN ('programme_create','link_template_upsert','commission_import')`)).rows[0].n).toBe(3);
  });
});

describe('public catalogue and affiliate redirect', () => {
  let offerId = '';
  beforeAll(async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    const p = await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('test-laptop','Test Laptop 15 inch for video editing','physical',$1,'active','{}') RETURNING id`, [cat]);
    const o = await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url)
      VALUES ($1,'affiliate','US','USD',799,'active','in_stock','m','sku1','https://merchant.example/p/1?tag=store-21') RETURNING id`, [p.rows[0].id]);
    offerId = o.rows[0].id;
  });
  it('sitemap lists only product pages with real content of their own (25 Dec 2026, Search Console: 1,497 discovered, not indexed)', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    const make = async (slug: string, desc: string, specs: number) => {
      const id = (await db.query(`INSERT INTO products (slug, title, description, product_type, category_id, status, indexable) VALUES ($1,$2,$3,'physical',$4,'active',true) RETURNING id`, [slug, slug, desc, cat])).rows[0].id;
      for (let i = 0; i < specs; i++) await db.query(`INSERT INTO product_specs (product_id, key, value) VALUES ($1,$2,'v')`, [id, `k${i}`]);
    };
    await make('sitemap-rich', 'x'.repeat(320), 4);
    await make('sitemap-short-description', 'x'.repeat(150), 4);
    await make('sitemap-few-specs', 'x'.repeat(400), 2);
    const slugs = (await request(http).get('/catalog/sitemap').expect(200)).body.map((r: any) => r.slug);
    expect(slugs).toContain('sitemap-rich');
    expect(slugs).not.toContain('sitemap-short-description');
    expect(slugs).not.toContain('sitemap-few-specs');
    expect(slugs.length).toBeLessThanOrEqual(200);
  });
  it('search finds real products and logs the query', async () => {
    const r = await request(http).get('/catalog/search?q=video%20editing&country=US&maxPrice=800').expect(200);
    expect(r.body.results[0].slug).toBe('test-laptop');
    expect((await db.query(`SELECT 1 FROM search_history WHERE query='video editing'`)).rowCount).toBe(1);
  });
  it('category counts list only categories with active products, per market (owner 16 Dec: no empty category pages)', async () => {
    const r = await request(http).get('/catalog/categories?country=US').expect(200);
    const top = r.body.categories.find((c: { slug: string }) => c.slug === 'electronics');
    expect(top).toMatchObject({ total: 1, local: 1 });
    expect(r.body.categories.every((c: { total: number }) => c.total > 0)).toBe(true);
    expect((await request(http).get('/catalog/categories?country=GB').expect(200)).body.categories.find((c: { slug: string }) => c.slug === 'electronics').local).toBe(0);
    await request(http).get('/catalog/categories?country=usa').expect(400);
  });
  it('diverse browsing shows one product per brand family before repeats', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    for (const [slug, title, rank] of [['zr-a', 'Zeta Ring A', 1], ['zr-b', 'Zeta Ring B', 2], ['zr-c', 'Zeta Ring C', 3], ['om-1', 'Other Mug', 4]] as const) {
      const id = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, featured_rank) VALUES ($1,$2,'physical',$3,'active',$4) RETURNING id`, [slug, title, cat, rank])).rows[0].id;
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url) VALUES ($1,'affiliate','US','USD',30,'active','in_stock','shop',$2,'https://t.example/x')`, [id, slug]);
    }
    const slugs = (await request(http).get('/catalog/search?q=&country=US&diverse=1').expect(200)).body.results.map((x: { slug: string }) => x.slug);
    expect(slugs.indexOf('om-1')).toBeLessThan(slugs.indexOf('zr-b'));
    expect(slugs.indexOf('zr-a')).toBeLessThan(slugs.indexOf('om-1'));
    await db.query(`DELETE FROM products WHERE slug IN ('zr-a','zr-b','zr-c','om-1')`);
  });
  it('search relevance: a word only in the description never brings up an unrelated product; title matches rank first', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    for (const [slug, title, desc] of [['rl-stand', 'Adjustable Laptop Stand', 'Keeps your earbuds and phone tidy on the desk'], ['rl-buds', 'Wireless Earbuds with Case', 'Bluetooth 5.3'],
      ['rl-press', 'Mug Heat Press Machine', 'Prints mugs'], ['rl-mug', 'Ceramic Coffee Mug', 'Holds 12 oz; dishwasher safe mug']] as const) {
      const id = (await db.query(`INSERT INTO products (slug, title, description, product_type, category_id, status) VALUES ($1,$2,$3,'physical',$4,'active') RETURNING id`, [slug, title, desc, cat])).rows[0].id;
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url) VALUES ($1,'affiliate','US','USD',20,'active','in_stock','shop',$2,'https://t.example/x')`, [id, slug]);
    }
    expect((await request(http).get('/catalog/search?q=earbuds&country=US').expect(200)).body.results.map((x: { slug: string }) => x.slug)).toEqual(['rl-buds']);
    const gift = (await request(http).get('/catalog/search?q=earbuds%20for%20her&country=US').expect(200)).body.results.map((x: { slug: string }) => x.slug);
    expect(gift).toEqual(['rl-buds']); // "for her" are not product words
    await db.query(`DELETE FROM products WHERE slug LIKE 'rl-%'`);
  });
  it('groups sizes of one product into one card ("From" price, option count) and lists the other options on the product page', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    for (const [slug, title, price] of [['sk-67', 'Satin Midi Skirt 6-7', 25], ['sk-89', 'Satin Midi Skirt 8-9 Years', 22], ['sk-xl', 'Satin Midi Skirt - XL', 30], ['ph-15', 'Phone 15', 500], ['ph-14', 'Phone 14', 400]] as const) {
      const id = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status) VALUES ($1,$2,'physical',$3,'active') RETURNING id`, [slug, title, cat])).rows[0].id;
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id, tracked_url) VALUES ($1,'affiliate','US','USD',$2,'active','in_stock','shop',$3,'https://t.example/x')`, [id, price, slug]);
    }
    const skirts = (await request(http).get('/catalog/search?q=satin&country=US').expect(200)).body.results;
    expect(skirts).toHaveLength(1);
    expect(skirts[0]).toMatchObject({ slug: 'sk-89', price: 22, options: 3 });
    const phones = (await request(http).get('/catalog/search?q=phone&country=US').expect(200)).body.results.map((x: { slug: string }) => x.slug);
    expect(phones.sort()).toEqual(['ph-14', 'ph-15']); // model numbers are different products
    const d = (await request(http).get('/catalog/products/sk-67').expect(200)).body;
    expect(d.options.map((o: { slug: string }) => o.slug).sort()).toEqual(['sk-89', 'sk-xl']);
    await db.query(`DELETE FROM products WHERE slug IN ('sk-67','sk-89','sk-xl','ph-15','ph-14')`);
  });
  it('75 permanent campaigns: staff only, at most 8 promoted, waiting needs a reason, changes are audited', async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    await request(http).get('/admin/marketing/campaigns').expect(401);
    const list = (await request(http).get('/admin/marketing/campaigns').set(auth).expect(200)).body.campaigns;
    expect(list).toHaveLength(75);
    const set = (id: number, b: object) => request(http).patch(`/admin/marketing/campaigns/${id}`).set(auth).send(b);
    await set(76, { status: 'PAUSED' }).expect(400);
    await set(2, {}).expect(400);
    await set(2, { orders: 5 }).expect(400); // results are counted, never typed in
    await set(49, { promoted: true }).expect(400); // 8 are promoted already
    await set(49, { status: 'AWAITING_DEPENDENCY' }).expect(400);
    await set(49, { status: 'AWAITING_DEPENDENCY', dependency: 'Photo upload' }).expect(200);
    await set(49, { status: 'READY', dependency: null, nextRunAt: '2027-01-01T17:00:00+05:30', reviewed: true }).expect(200);
    const c = (await db.query(`SELECT status, dependency, last_reviewed_at IS NOT NULL reviewed FROM marketing_campaigns WHERE id=49`)).rows[0];
    expect(c).toEqual({ status: 'READY', dependency: null, reviewed: true });
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='marketing_campaign'`)).rows[0].n).toBe(2);
  });

  it('Merchant feed lists only costed US direct-sale items in stock with a photo, shipping included in the price, never affiliate offers', async () => {
    expect((await request(http).get('/catalog/merchant-feed').expect(200)).body.items).toEqual([]); // the laptop is an affiliate offer
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    const mk = async (slug: string, ship: number | null, img: boolean) => {
      const id = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status) VALUES ($1,$1,'physical',$2,'active') RETURNING id`, [slug, cat])).rows[0].id;
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, status, availability, source_merchant, source_product_id, cost_breakdown)
        VALUES ($1,'dropship','US','USD',20,$2,'active','in_stock','cj',$3,$4)`, [id, ship, slug, ship == null ? null : JSON.stringify({ fixed: { supplierCost: 8, shipping: ship } })]);
      if (img) await db.query(`INSERT INTO product_images (product_id, url, sort_order, usage_rights) VALUES ($1,'https://img.example/x.jpg',0,'supplier feed')`, [id]);
    };
    await mk('feed-ok', 4.5, true); await mk('feed-no-ship', null, true); await mk('feed-no-img', 3, false);
    const items = (await request(http).get('/catalog/merchant-feed').expect(200)).body.items;
    expect(items.map((x: { slug: string }) => x.slug)).toEqual(['feed-ok']);
    // A15 prices our own items over supplier cost + delivery, so shoppers pay no separate shipping (17 Dec: it was charged twice).
    expect(items[0]).toMatchObject({ price: 20, shipping: 0, currency_code: 'USD', image: 'https://img.example/x.jpg' });
    // 23 Dec: Admin overrides per item (a cleaner stored photo, or leave out); only the product's own photos are accepted.
    const auth = { Authorization: `Bearer ${adminToken}` };
    const pid = items[0].id as string;
    await db.query(`INSERT INTO product_images (product_id, url, sort_order, usage_rights) VALUES ($1,'https://img.example/clean.jpg',1,'supplier feed')`, [pid]);
    expect((await request(http).get(`/admin/products/${pid}/images`).set(auth).expect(200)).body.images).toHaveLength(2);
    await request(http).patch('/admin/settings/merchant_feed_overrides').set(auth).send({ [pid]: { image: 'https://elsewhere.example/a.jpg' } }).expect(400);
    await request(http).patch('/admin/settings/merchant_feed_overrides').set(auth).send({ [pid]: { image: 'https://img.example/clean.jpg' } }).expect(200);
    expect((await request(http).get('/catalog/merchant-feed').expect(200)).body.items[0].image).toBe('https://img.example/clean.jpg');
    await request(http).patch('/admin/settings/merchant_feed_overrides').set(auth).send({ [pid]: { exclude: true } }).expect(200);
    expect((await request(http).get('/catalog/merchant-feed').expect(200)).body.items).toEqual([]);
    await request(http).patch('/admin/settings/merchant_feed_overrides').set(auth).send({ [pid]: null }).expect(200);
    expect((await request(http).get('/catalog/merchant-feed').expect(200)).body.items).toHaveLength(1);
    // Read-only audit evidence (23 Dec).
    expect((await request(http).get('/admin/evidence?days=7').set(auth).expect(200)).body).toMatchObject({ days: 7 });
    expect((await request(http).get('/admin/owner-outbox/rows?hours=24').set(auth).expect(200)).body.rows).toEqual([]);
    // 29 Dec: a queued outbox email can be withdrawn; a sent one never changes, and A36 skips the withdrawn one.
    const ob = (await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by, status) VALUES ('press@example.test','TEST pitch','TEST body text long enough','test','queued'), ('done@example.test','TEST sent','TEST body text long enough','test','sent') RETURNING id`)).rows.map((r) => r.id);
    await request(http).post('/admin/owner-outbox/withdraw').send({ ids: ob }).expect(401);
    await request(http).post('/admin/owner-outbox/withdraw').set(auth).send({ ids: ['nope'] }).expect(400);
    expect((await request(http).post('/admin/owner-outbox/withdraw').set(auth).send({ ids: ob }).expect(200)).body).toEqual({ withdrawn: 1, notQueued: 1 });
    expect((await db.query(`SELECT status FROM owner_outbox WHERE id = ANY($1) ORDER BY to_email`, [ob])).rows.map((r) => r.status)).toEqual(['sent', 'withdrawn']);
    expect((await request(http).get('/admin/owner-outbox/rows?hours=24').set(auth).expect(200)).body.rows.find((r: any) => r.id === ob[0])).toMatchObject({ status: 'withdrawn' });
    const { sendOwnerOutbox } = await import('@gacp/db');
    expect(await sendOwnerOutbox(db, {})).toMatchObject({ sent: 0 });
    expect((await db.query(`SELECT status FROM owner_outbox WHERE id=$1`, [ob[0]])).rows[0].status).toBe('withdrawn');
    await db.query(`DELETE FROM owner_outbox WHERE id = ANY($1)`, [ob]);
    // 24 Dec (agents as one team): the market list A20 and A37 search after real asks.
    await request(http).patch('/admin/settings/demand_focus').send({ topics: ['rice'] }).expect(401);
    await request(http).patch('/admin/settings/demand_focus').set(auth).send({ topics: ['<script>'] }).expect(400);
    await request(http).patch('/admin/settings/demand_focus').set(auth).send({ topics: Array.from({ length: 16 }, (_, i) => `topic ${i}`) }).expect(400);
    expect((await request(http).patch('/admin/settings/demand_focus').set(auth).send({ topics: ['Basmati rice', 'basmati rice', 'Spices'] }).expect(200)).body.topics).toEqual(['basmati rice', 'Spices']);
    expect((await request(http).get('/admin/settings/demand_focus').set(auth).expect(200)).body.topics).toEqual(['basmati rice', 'Spices']);
    await db.query(`DELETE FROM system_settings WHERE key='demand_focus'`);
    // 31 Dec (owner's card): queued emails per hour, 1-20.
    await request(http).patch('/admin/settings/owner_outbox_per_hour').send({ perHour: 8 }).expect(401);
    await request(http).patch('/admin/settings/owner_outbox_per_hour').set(auth).send({ perHour: 50 }).expect(400);
    expect((await request(http).patch('/admin/settings/owner_outbox_per_hour').set(auth).send({ perHour: 8 }).expect(200)).body.perHour).toBe(8);
    expect((await request(http).get('/admin/owner-outbox').set(auth).expect(200)).body.perRun).toBe(8);
    await db.query(`DELETE FROM system_settings WHERE key='owner_outbox_per_hour'`);
    await db.query(`DELETE FROM system_settings WHERE key='merchant_feed_overrides'`);
    await db.query(`DELETE FROM products WHERE slug LIKE 'feed-%'`);
  });
  it('direct offers show in production but offer Buy now only with live PayPal (owner 16 Dec: all products live)', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    const id = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status) VALUES ('pp-mode','PP mode','physical',$1,'active') RETURNING id`, [cat])).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, shipping_price, status, availability, source_merchant, source_product_id) VALUES ($1,'dropship','US','USD',20,4,'active','in_stock','cj','pp-mode')`, [id]);
    const saved = { ...process.env };
    try {
      Object.assign(process.env, { NODE_ENV: 'production', PAYPAL_CLIENT_ID: 'x', PAYPAL_CLIENT_SECRET: 'y', PAYPAL_ENV: 'sandbox' });
      expect((await request(http).get('/catalog/products/pp-mode').expect(200)).body.offers[0].action).toEqual({ type: 'unavailable', reason: 'Checkout for this item opens soon' });
      Object.assign(process.env, { PAYPAL_ENV: 'live', PAYPAL_LIVE_ENABLED: 'true' });
      expect((await request(http).get('/catalog/products/pp-mode').expect(200)).body.offers[0].action.type).toBe('add_to_cart');
    } finally { process.env = saved; await db.query(`DELETE FROM products WHERE slug='pp-mode'`); }
  });
  it('affiliate offers redirect via /go with attribution intact and a logged click (AC6, AC7)', async () => {
    const pr = await request(http).get('/catalog/products/test-laptop').expect(200);
    expect(pr.body.offers[0].action).toEqual({ type: 'redirect', url: `/go/${offerId}` });
    const r = await request(http).get(`/go/${offerId}`).expect(302);
    expect(r.headers.location).toContain('tag=store-21');
    expect((await db.query(`SELECT 1 FROM affiliate_clicks WHERE offer_id=$1`, [offerId])).rowCount).toBe(1);
    // supertest sends no browser user agent: recorded, but flagged so it never counts as a shopper click.
    expect((await db.query(`SELECT is_bot FROM affiliate_clicks WHERE offer_id=$1`, [offerId])).rows[0].is_bot).toBe(true);
    await request(http).get(`/go/${offerId}`).set('user-agent', 'Mozilla/5.0 (iPhone) Mobile Safari').set('referer', 'https://buysense.online/p/test-laptop').expect(302);
    expect((await db.query(`SELECT is_bot, ua_class, internal FROM affiliate_clicks WHERE offer_id=$1 AND referrer IS NOT NULL`, [offerId])).rows[0]).toEqual({ is_bot: false, ua_class: 'mobile', internal: false });
  });
  it('product page lists related products from internal linking, only live ones', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE slug='electronics--laptops'`)).rows[0].id;
    const a = (await db.query(`SELECT id FROM products WHERE slug='test-laptop'`)).rows[0].id;
    const b = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status) VALUES ('test-laptop-2','Test Laptop 14','physical',$1,'active') RETURNING id`, [cat])).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id, tracked_url) VALUES ($1,'affiliate','US','USD',699,'active','m','sku2','https://merchant.example/p/2')`, [b]);
    await db.query(`INSERT INTO product_links (product_id, related_id, reason, score) VALUES ($1,$2,'cheaper_alternative',1)`, [a, b]);
    let r = await request(http).get('/catalog/products/test-laptop').expect(200);
    expect(r.body.related).toEqual([expect.objectContaining({ slug: 'test-laptop-2', price: 699, reason: 'cheaper_alternative' })]);
    await db.query(`UPDATE products SET status='suspended' WHERE id=$1`, [b]);
    r = await request(http).get('/catalog/products/test-laptop').expect(200);
    expect(r.body.related).toEqual([]);
  });
  it('contact form stores genuine messages and rejects bots and floods (S19)', async () => {
    await request(http).post('/contact').send({ email: 'c@example.test', message: 'short' }).expect(400);
    await request(http).post('/contact').send({ email: 'c@example.test', message: 'I am a bot filling every field', website: 'http://spam' }).expect(400);
    for (let i = 0; i < 5; i++) await request(http).post('/contact').send({ email: 'c@example.test', subject: 'Order', message: `Where is my parcel number ${i}?` }).expect(201);
    await request(http).post('/contact').send({ email: 'c@example.test', message: 'One message too many here' }).expect(400);
    expect((await db.query(`SELECT count(*)::int n FROM customer_enquiries WHERE email='c@example.test'`)).rows[0].n).toBe(5);
    expect((await db.query(`SELECT count(*)::int n FROM agent_tasks WHERE agent_code='A41' AND kind='run_now'`)).rows[0].n).toBe(5);
  });
  it('price alerts need email set up, then double opt-in, with one-click stop (S18)', async () => {
    await request(http).post('/alerts').send({ email: 'x', productSlug: 'test-laptop', kind: 'price_drop' }).expect(400);
    const body = { email: 'a@b.co', productSlug: 'test-laptop', kind: 'price_drop', targetPrice: 700, currency: 'USD' };
    await request(http).post('/alerts').send(body).expect(503); // no SMTP: refused honestly
    const sent: any[] = [];
    setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
    process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
    try {
      const r = await request(http).post('/alerts').send(body).expect(201);
      expect(r.body.status).toBe('confirmation_sent');
      const a = (await db.query(`SELECT active, confirm_token, stop_token FROM price_alerts WHERE id=$1`, [r.body.id])).rows[0];
      expect(a.active).toBe(false);
      expect(sent[0].to).toBe('a@b.co'); expect(sent[0].text).toContain(`/api/alerts/confirm?token=${a.confirm_token}`);
      await request(http).get('/alerts/confirm?token=nope-nope-nope-nope-nope').expect(404);
      await request(http).get(`/alerts/confirm?token=${a.confirm_token}`).expect(200);
      expect((await db.query(`SELECT active, confirmed_at IS NOT NULL c FROM price_alerts WHERE id=$1`, [r.body.id])).rows[0]).toEqual({ active: true, c: true });
      await request(http).post(`/alerts/stop?token=${a.stop_token}`).expect(200);
      expect((await db.query(`SELECT active FROM price_alerts WHERE id=$1`, [r.body.id])).rows[0].active).toBe(false);
      expect((await db.query(`SELECT count(*)::int n FROM email_log WHERE kind='alert_confirm' AND status='sent'`)).rows[0].n).toBe(1);
      // support reply goes from the mailbox and marks the enquiry answered
      const e = (await db.query(`INSERT INTO customer_enquiries (email, subject, body) VALUES ('q@example.test','Order','Where is it?') RETURNING id`)).rows[0].id;
      await request(http).post(`/admin/support/${e}/reply`).set('Authorization', `Bearer ${adminToken}`).send({ text: 'short' }).expect(400);
      await request(http).post(`/admin/support/${e}/reply`).set('Authorization', `Bearer ${adminToken}`).send({ text: 'Thanks, your parcel left our partner today.' }).expect(200);
      expect(sent.at(-1)).toMatchObject({ to: 'q@example.test', subject: 'Re: Order', replyTo: 'info@example.test' });
      expect((await db.query(`SELECT status FROM customer_enquiries WHERE id=$1`, [e])).rows[0].status).toBe('answered');
    } finally { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; }
  });

  it('AI shopping agent compares real store offers for found products (owner 17 Dec 2026)', async () => {
    await request(http).get('/assistant/compare').expect(400);
    const r = await request(http).get('/assistant/compare?slugs=test-laptop,not-a-product').expect(200);
    const offers = r.body.offers['test-laptop'];
    expect(offers.length).toBeGreaterThan(0);
    expect(offers[0]).toHaveProperty('store'); expect(offers[0]).toHaveProperty('price');
    for (let i = 1; i < offers.length; i++) expect(offers[i].price + (offers[i].shipping ?? 0)).toBeGreaterThanOrEqual(offers[i - 1].price + (offers[i - 1].shipping ?? 0));
    expect(r.body.offers['not-a-product']).toBeUndefined();
  });

  it('find-it-for-me requests: honest without email, double opt-in, one-click stop, A40 queued on confirm', async () => {
    const body = { email: 'buyer@example.test', request: 'I need a standing desk under $300', maxPrice: 300, currency: 'USD' };
    await request(http).post('/requests').send({ ...body, maxPrice: -1 }).expect(400);
    await request(http).post('/requests').send(body).expect(503);
    const sent: any[] = [];
    setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
    process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
    try {
      await request(http).post('/requests').send({ ...body, request: 'please find me' }).expect(400); // no product words
      const r = await request(http).post('/requests').send(body).expect(201);
      const q = (await db.query(`SELECT terms, active, confirm_token, stop_token FROM shopping_requests WHERE id=$1`, [r.body.id])).rows[0];
      expect(q.terms).toBe('standing desk'); expect(q.active).toBe(false);
      expect(sent[0].text).toContain(`/api/requests/confirm?token=${q.confirm_token}`);
      expect(sent[0].text).toMatch(/never buy anything/);
      const shopPage = await request(http).get(`/requests/confirm?token=${q.confirm_token}`).expect(200);
      expect(shopPage.text).toContain('buysense-logo-light.svg'); expect(shopPage.text).not.toContain('launch-100'); // shopper: no business links
      expect((await db.query(`SELECT active FROM shopping_requests WHERE id=$1`, [r.body.id])).rows[0].active).toBe(true);
      expect((await db.query(`SELECT count(*)::int n FROM agent_tasks WHERE agent_code='A40' AND created_by='api'`)).rows[0].n).toBe(1);
      await request(http).get(`/requests/stop?token=${q.stop_token}`).expect(200);
      expect((await db.query(`SELECT active FROM shopping_requests WHERE id=$1`, [r.body.id])).rows[0].active).toBe(false);
    } finally { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; }
  });

  it('Price Watch (owner 18 Dec item 2): brand, delivery country, 30/60/90 days, source recorded, double opt-in', async () => {
    const sent: any[] = [];
    setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `w${sent.length}` }; }, verify: async () => true }));
    process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
    try {
      const body = { email: 'watcher@example.test', request: '27-inch 4K monitor', maxPrice: 250, currency: 'USD', country: 'US', brand: 'Dell', days: 90, source: 'watch' };
      await request(http).post('/requests').send({ ...body, days: 45 }).expect(400);
      await request(http).post('/requests').send({ ...body, source: 'api' }).expect(400); // only the API itself records 'api'
      const r = await request(http).post('/requests').send(body).expect(201);
      const q = (await db.query(`SELECT brand, source, country_code, active, round(extract(epoch FROM expires_at - created_at) / 86400)::int days FROM shopping_requests WHERE id=$1`, [r.body.id])).rows[0];
      expect(q).toMatchObject({ brand: 'Dell', source: 'watch', country_code: 'US', active: false, days: 90 });
      expect(sent.at(-1).text).toContain('(brand: Dell)'); expect(sent.at(-1).text).toContain('delivered to US'); expect(sent.at(-1).text).toContain('for 90 days');
      const plain = await request(http).post('/requests').send({ email: 'watcher2@example.test', request: 'standing desk', maxPrice: 300, currency: 'USD' }).expect(201);
      expect((await db.query(`SELECT brand, source, round(extract(epoch FROM expires_at - created_at) / 86400)::int days FROM shopping_requests WHERE id=$1`, [plain.body.id])).rows[0]).toEqual({ brand: null, source: 'site', days: 30 });
    } finally { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; }
  });

  it('research request (owner 18 Dec): no comparison yet -> product agents list with an expected time', async () => {
    await request(http).post('/catalog/research').send({ query: 'x' }).expect(400);
    const a = (await request(http).post('/catalog/research').send({ query: 'Acme Turbo Juicer 900W', country: 'US' }).expect(202)).body;
    expect(a.keyword).toBe('acme turbo juicer 900w'); expect(a.status).toBe('open'); expect(a.hours).toBe(48);
    expect(new Date(a.expectedBy).getTime()).toBeGreaterThan(Date.now() + 47 * 3600_000);
    await request(http).post('/catalog/research').send({ query: 'Acme Turbo Juicer 900W' }).expect(202);
    expect((await db.query(`SELECT requests FROM product_gaps WHERE keyword='acme turbo juicer 900w'`)).rows[0].requests).toBe(2);
  });

  it('seller applications reach the support inbox for A41; the AI listing writer refuses honestly without AI set up', async () => {
    await request(http).post('/sellers/apply').send({ email: 'shop@example.test', business: 'Green Pots', products: 'short' }).expect(400);
    await request(http).post('/sellers/apply').send({ email: 'shop@example.test', business: 'Green Pots', products: 'Handmade ceramic planters, $15-40', company: 'bot' }).expect(400);
    await request(http).post('/sellers/apply').send({ email: 'shop@example.test', business: 'Green Pots', products: 'Handmade ceramic planters, $15-40' }).expect(201);
    const e = (await db.query(`SELECT subject, body FROM customer_enquiries WHERE email='shop@example.test'`)).rows[0];
    expect(e.subject).toBe('Seller application: Green Pots'); expect(e.body).toContain('Handmade ceramic planters');
    const saved = process.env.LLM_API_KEY; delete process.env.LLM_API_KEY;
    try { await request(http).post('/sellers/listing-draft').send({ product: 'Planter', notes: 'Ceramic, 12 cm, drainage hole' }).expect(503); }
    finally { if (saved) process.env.LLM_API_KEY = saved; }
  });
  it('Cuelinks self-test makes real-shaped API calls and marks the programme integrated only on success', async () => {
    const auth = { Authorization: `Bearer ${adminToken}` };
    let r = await request(http).post('/admin/affiliate/cuelinks/selftest').set(auth).expect(200);
    expect(r.body.steps[0]).toMatchObject({ step: 'credentials', ok: false });
    const seen: string[] = [];
    vi.stubGlobal('fetch', async (input: URL | string, init?: RequestInit) => {
      const u = new URL(String(input)); seen.push(`${init?.method ?? 'GET'} ${u.pathname}`);
      const json = (status: number, data: unknown) => new Response(JSON.stringify(data), { status });
      if ((init?.headers as Record<string, string>).Authorization !== 'Token good-key') return json(401, { error: 'invalid token' });
      if (u.pathname.endsWith('/ping')) return json(200, { publisher: { currency: 'INR' } });
      if (u.pathname.endsWith('/campaigns')) return json(200, { data: [{ id: 1, name: 'Amazon' }] });
      if (u.pathname.endsWith('/links/convert')) return json(200, { data: { tracking_url: 'https://linksredirect.com/?cid=342266&url=x', affiliated: true, original_url: 'https://www.amazon.in/', campaign: { id: 1, name: 'Amazon' } } });
      if (u.pathname.endsWith('/transactions')) return json(200, { data: [], meta: { next_page: null } });
      return json(404, {});
    });
    process.env.CUELINKS_CHANNEL_ID = '342266';
    try {
      process.env.CUELINKS_API_KEY = 'bad-key';
      r = await request(http).post('/admin/affiliate/cuelinks/selftest').set(auth).expect(200);
      expect(r.body.ok).toBe(false);
      expect(JSON.stringify(r.body)).not.toContain('bad-key');
      expect((await db.query(`SELECT status FROM affiliate_programmes WHERE name='Cuelinks'`)).rows[0].status).toBe('research_candidate');
      process.env.CUELINKS_API_KEY = 'good-key';
      r = await request(http).post('/admin/affiliate/cuelinks/selftest').set(auth).expect(200);
      expect(r.body.ok).toBe(true);
      expect(seen.slice(-4)).toEqual(['GET /pub_api/v3/ping', 'GET /pub_api/v3/campaigns', 'POST /pub_api/v3/links/convert', 'GET /pub_api/v3/transactions']);
      expect((await db.query(`SELECT status FROM affiliate_programmes WHERE name='Cuelinks'`)).rows[0].status).toBe('integrated');
      expect((await db.query(`SELECT status FROM integration_credentials WHERE integration='cuelinks'`)).rows[0].status).toBe('verified');
    } finally { vi.unstubAllGlobals(); delete process.env.CUELINKS_API_KEY; delete process.env.CUELINKS_CHANNEL_ID; }
  });
});

describe('brute-force and abuse limits (S27, 15 Dec 2026)', () => {
  const VICTIM = 'victim@example.test';
  beforeAll(async () => { await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ($1,$2,true)`, [VICTIM, await hashPassword('victim long password 1')]); });
  it('locks an account after repeated wrong passwords, even with the right one, and records it', async () => {
    for (let i = 0; i < 3; i++) await request(http).post('/auth/login').send({ email: VICTIM, password: `guess ${i}` }).expect(401);
    const r = await request(http).post('/auth/login').send({ email: 'Victim@Example.test', password: 'victim long password 1' }).expect(429);
    expect(r.body.message).toMatch(/15 minutes/);
    expect((await db.query(`SELECT 1 FROM security_events WHERE kind='login_locked'`)).rowCount).toBe(1);
  });
  it('ends the session after repeated wrong 2FA codes', async () => {
    await db.query(`DELETE FROM audit_logs WHERE subject_id=$1`, [VICTIM]);
    const t = (await request(http).post('/auth/login').send({ email: VICTIM, password: 'victim long password 1' }).expect(200)).body.token;
    const e = await request(http).post('/auth/mfa/enrol').set('Authorization', `Bearer ${t}`).expect(200);
    const wrong = String((Number(totp(e.body.secret)) + 500_000) % 1_000_000).padStart(6, '0');
    for (let i = 0; i < 3; i++) await request(http).post('/auth/mfa/verify').set('Authorization', `Bearer ${t}`).send({ code: wrong }).expect(401);
    await request(http).post('/auth/mfa/verify').set('Authorization', `Bearer ${t}`).send({ code: totp(e.body.secret) }).expect(429);
    await request(http).get('/auth/me').set('Authorization', `Bearer ${t}`).expect(401); // session revoked
    expect((await db.query(`SELECT 1 FROM security_events WHERE kind='mfa_locked'`)).rowCount).toBe(1);
  });
  it('never lets the public consent endpoint opt someone in (only out)', async () => {
    await request(http).post('/consent').send({ email: 'stranger@example.test', channel: 'email', status: 'opted_in', source: 'x' }).expect(400);
    await request(http).post('/consent').send({ email: 'stranger@example.test', channel: 'email', status: 'opted_out', source: 'x' }).expect(200);
  });
  it('admin security summary reports events and how the server sees the caller', async () => {
    const r = await request(http).get('/admin/security/summary').set('Authorization', `Bearer ${adminToken}`).expect(200);
    expect(r.body.byDay.map((x: any) => x.kind).sort()).toEqual(['login_locked', 'mfa_locked']);
    expect(typeof r.body.yourAddressAsSeen).toBe('string');
    await request(http).get('/admin/security/summary').expect(401);
  });
});
