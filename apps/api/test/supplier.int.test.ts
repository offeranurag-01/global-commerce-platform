import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';

// Supplier portal + buyer RFQ quotes (owner procurement mandate 17 Dec 2026, Phase B, D16).
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';
// Supplier terms version depends on the date (per-RFQ fee from 18 Dec 2026, new rates from 1 Jan 2027): pin the first version for the older flows.
process.env.SUPPLIER_TERMS_TODAY = '2026-12-17';

const { migrate, seed, setMailTransportForTests, outreachStopToken } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
const { totp, hashPassword } = await import('../dist/security.js');
const { parseCatalog } = await import('../dist/supplier.controller.js');
const { shopEligible } = await import('@gacp/db');
let db: pg.Pool; let app: any; let http: any;
const sent: any[] = [];

/** A signed-in BuySense account (buyer session cookie), created directly: login itself is covered by account tests. */
async function account(email: string) {
  const id = (await db.query(`INSERT INTO users (email, password_hash, is_admin, email_verified_at) VALUES ($1,'x',false,now()) RETURNING id`, [email])).rows[0].id;
  const token = randomBytes(24).toString('base64url');
  await db.query(`INSERT INTO sessions (user_id, token_hash, kind, mfa_verified, expires_at) VALUES ($1,$2,'buyer',true, now() + interval '1 day')`,
    [id, createHash('sha256').update(token).digest('hex')]);
  return { Cookie: `bsid=${token}` };
}

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
  process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
});
afterAll(async () => { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; await app?.close(); await db?.end(); });

describe('catalogue CSV', () => {
  it('parses quoted cells and reports bad rows without saving any', () => {
    const ok = parseCatalog('sku,title,category,unit_price,currency,moq\nA1,"Chair, mesh ""pro""",office,74.5,usd,10\nA2,Desk,office,120,USD,\n');
    expect(ok.errors).toEqual([]);
    expect(ok.rows[0]).toMatchObject({ sku: 'A1', title: 'Chair, mesh "pro"', unitPrice: 74.5, currency: 'USD', moq: 10 });
    expect(ok.rows[1].moq).toBe(1);
    const bad = parseCatalog('sku,title,unit_price,currency\nA1,Chair,-3,USD\nA1,Chair,3,USD\nA1,Chair,3,USD\n');
    expect(bad.errors[0]).toMatch(/Row 2: unit_price/);
    expect(bad.errors[1]).toMatch(/Row 4: sku appears twice/);
    expect(parseCatalog('name,price\nx,1').errors[0]).toMatch(/Missing column/);
  });
});

describe('supplier portal', () => {
  it('register → pending (owner action) → owner verifies with a note → quote → buyer compares and proceeds; nothing charged', async () => {
    await request(http).get('/supplier/me').expect(401);
    const sup = await account('sales@chairs.test');
    const sup2 = await account('hello@desks.test');
    await db.query(`INSERT INTO partner_prospects (kind, name, website, host, discovered_by) VALUES ('wholesaler','Chairs Co','https://chairs.test','chairs.test','A20')`);

    await request(http).post('/supplier/register').set(sup).send({ company: 'Chairs Co', contactName: 'Sam', country: 'US' }).expect(400); // terms not accepted
    const reg = await request(http).post('/supplier/register').set(sup)
      .send({ company: 'Chairs Co', contactName: 'Sam', country: 'us', website: 'https://www.chairs.test', kind: 'wholesaler', categories: ['office'], shipsTo: ['US'], acceptTerms: true }).expect(201);
    expect(reg.body.status).toBe('pending');
    expect((await db.query(`SELECT status FROM partner_prospects WHERE host='chairs.test'`)).rows[0].status).toBe('applied');
    expect((await db.query(`SELECT title FROM owner_actions WHERE dedupe_key=$1`, [`supplier-verify-${reg.body.id}`])).rows[0].title).toMatch(/Verify new supplier: Chairs Co/);
    await request(http).post('/supplier/register').set(sup2).send({ company: 'Desks Ltd', contactName: 'Kim', country: 'GB', shipsTo: ['US', 'GB'], acceptTerms: true, utmSource: 'linkedin', utmCampaign: 'bad tag <x>' }).expect(201);
    expect((await db.query(`SELECT utm_source, utm_campaign FROM supplier_accounts WHERE company='Desks Ltd'`)).rows[0]).toEqual({ utm_source: 'linkedin', utm_campaign: null }); // unsafe tags are dropped, never a failed sign-up

    // Catalogue upload works while pending; RFQs and quoting do not.
    const up = await request(http).put('/supplier/catalog').set(sup).send({ csv: 'sku,title,unit_price,currency,moq\nC1,Mesh office chair,74,USD,10\n' }).expect(200);
    expect(up.body).toMatchObject({ saved: 1, errors: [], shop: null });
    expect((await request(http).put('/supplier/catalog').set(sup).send({ csv: 'sku,title,unit_price,currency\nC2,x,abc,USD\n' }).expect(200)).body.saved).toBe(0);
    expect((await request(http).get('/supplier/catalog').set(sup).expect(200)).body).toHaveLength(1);
    await request(http).get('/supplier/rfqs').set(sup).expect(403);

    // A confirmed business RFQ from a buyer.
    const rid = (await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, needed_by, company, active, confirmed_at)
      VALUES ('buyer@biz.test','Mesh office chair','mesh or chair',150,'USD','US','c1','s1','business',20, current_date + 30,'Buyer Inc',true,now()) RETURNING id`)).rows[0].id;

    // Owner verifies (note required).
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    await request(http).get('/admin/procurement/suppliers').set(sup).expect(401);
    const list = (await request(http).get('/admin/procurement/suppliers').set(auth).expect(200)).body;
    expect(list).toHaveLength(2);
    const [chairs, desks] = ['Chairs Co', 'Desks Ltd'].map((n) => list.find((s: any) => s.company === n).id);
    await request(http).post(`/admin/procurement/suppliers/${chairs}/verify`).set(auth).send({}).expect(400);
    sent.length = 0;
    await request(http).post(`/admin/procurement/suppliers/${chairs}/verify`).set(auth).send({ note: 'Website, US address and phone checked' }).expect(200);
    await request(http).post(`/admin/procurement/suppliers/${desks}/verify`).set(auth).send({ note: 'Companies House record checked' }).expect(200);
    expect(sent.map((m) => m.to).sort()).toEqual(['hello@desks.test', 'sales@chairs.test']);
    expect((await db.query(`SELECT status FROM owner_actions WHERE dedupe_key=$1`, [`supplier-verify-${chairs}`])).rows[0].status).toBe('done');

    // Verified supplier sees the RFQ without the buyer's email, company or budget.
    const open = (await request(http).get('/supplier/rfqs').set(sup).expect(200)).body;
    expect(open).toHaveLength(1);
    expect(JSON.stringify(open)).not.toMatch(/buyer@biz\.test|Buyer Inc|max_price/);
    // Owner 31 Dec: contact details the buyer typed into the request are taken out too.
    const typed = (await db.query(`SELECT details FROM shopping_requests WHERE id=$1`, [rid])).rows[0].details;
    await db.query(`UPDATE shopping_requests SET details='Mesh back, 600 x 600 mm. Buyer Inc, call +1 415 555 0100, www.buyerinc.test' WHERE id=$1`, [rid]);
    const cleaned = (await request(http).get('/supplier/rfqs').set(sup).expect(200)).body[0];
    expect(cleaned.details).toContain('Mesh back, 600 x 600 mm'); expect(cleaned.details).not.toMatch(/Buyer Inc|555|buyerinc/); expect(cleaned).not.toHaveProperty('company');
    await db.query(`UPDATE shopping_requests SET details=$2 WHERE id=$1`, [rid, typed]);

    sent.length = 0;
    const base = { quantity: 20, currency: 'USD', leadDays: 7, validUntil: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10) };
    // Owner item 8: quoting needs the current supplier terms accepted (version checked, audited).
    const noTerms = await request(http).post(`/supplier/rfqs/${rid}/quote`).set(sup).send({ ...base, unitPrice: 90 }).expect(403);
    expect(noTerms.body.message).toMatch(/supplier terms/);
    const me0 = (await request(http).get('/supplier/me').set(sup).expect(200)).body;
    expect(me0.terms).toMatchObject({ current: '2026-12-17', accepted: false, rates: { rfq: 0.01, business: 0.015 }, upcoming: { version: '2026-12-18', effectiveFrom: '2026-12-18' }, rfqFeePerRequest: false });
    await request(http).post('/supplier/terms/accept').set(sup).send({ version: '2026-12-17' }).expect(400); // box not ticked
    await request(http).post('/supplier/terms/accept').set(sup).send({ version: '2025-01-01', accept: true }).expect(400); // old version
    await request(http).post('/supplier/terms/accept').set(sup).send({ version: '2026-12-17', accept: true }).expect(200);
    await request(http).post('/supplier/terms/accept').set(sup2).send({ version: '2026-12-17', accept: true }).expect(200);
    expect((await request(http).get('/supplier/me').set(sup).expect(200)).body.terms.accepted).toBe(true);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='supplier_terms_accepted'`)).rows[0].n).toBe(2);
    await request(http).post(`/supplier/rfqs/${rid}/quote`).set(sup).send({ ...base, unitPrice: 90, validUntil: '2020-01-01' }).expect(400);
    const q1 = (await request(http).post(`/supplier/rfqs/${rid}/quote`).set(sup).send({ ...base, unitPrice: 90, shipping: 40 }).expect(201)).body.id;
    await request(http).post(`/supplier/rfqs/${rid}/quote`).set(sup).send({ ...base, unitPrice: 85, shipping: 40 }).expect(201); // update, no 2nd email
    const q2 = (await request(http).post(`/supplier/rfqs/${rid}/quote`).set(sup2).send({ ...base, unitPrice: 80, shipping: 300, leadDays: 20 }).expect(201)).body.id;
    // Owner 31 Dec 2026: private request = quotes go through BuySense. The buyer hears nothing until the owner approves our price.
    expect(sent.filter((m) => m.to === 'buyer@biz.test')).toHaveLength(0);
    expect((await db.query(`SELECT count(*)::int n FROM rfq_quotes`)).rows[0].n).toBe(2);
    expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE dedupe_key LIKE $1`, [`rfq-our-price-%`])).rows[0].n).toBe(3); // 2 quotes + 1 changed price
    const buyer = await account('buyer@biz.test');
    const other = await account('someone@else.test');
    expect((await request(http).get('/account/rfqs').set(buyer).expect(200)).body[0].quotes).toEqual([]);
    await request(http).post(`/account/rfqs/${rid}/quotes/${q1}/proceed`).set(buyer).expect(404); // not approved yet

    // Owner sets our price in Admin: never below the supplier's, only by an admin, audited; one email per quotation.
    const waiting = (await request(http).get('/admin/procurement/rfq-quotes/waiting').set(auth).expect(200)).body;
    expect(waiting.map((w: any) => w.company).sort()).toEqual(['Chairs Co', 'Desks Ltd']);
    await request(http).get('/admin/procurement/rfq-quotes/waiting').set(sup).expect(401);
    await request(http).post(`/admin/procurement/rfq-quotes/${q1}/our-price`).set(sup).send({ unitPrice: 95 }).expect(401);
    await request(http).post(`/admin/procurement/rfq-quotes/${q1}/our-price`).set(auth).send({ unitPrice: 80 }).expect(400); // below supplier's 85
    await request(http).post(`/admin/procurement/rfq-quotes/${q1}/our-price`).set(auth).send({ unitPrice: 95, note: 'Price includes packing' }).expect(200);
    expect((await request(http).post(`/admin/procurement/rfq-quotes/${q2}/our-price`).set(auth).send({ unitPrice: 88 }).expect(200)).body).toMatchObject({ total: 2060, emailed: true });
    expect((await request(http).post(`/admin/procurement/rfq-quotes/${q2}/our-price`).set(auth).send({ unitPrice: 90 }).expect(200)).body.emailed).toBe(false); // change, no 2nd email
    const mails = sent.filter((m) => m.to === 'buyer@biz.test');
    expect(mails).toHaveLength(2);
    expect(mails[0].subject).toMatch(/Your quotation from BuySense/);
    expect(mails[0].text).toMatch(/20 × 95\.00 USD, total 1940\.00 USD/);
    expect(JSON.stringify(mails)).not.toMatch(/Chairs|Desks|chairs\.test|desks|85\.00|80\.00/);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='rfq_our_price_approved'`)).rows[0].n).toBe(3);

    // Buyer view: only our quotations, ranked by our total (95×20+40=1940 beats 90×20+300=2100); no supplier details or prices.
    expect((await request(http).get('/account/rfqs').set(other).expect(200)).body).toEqual([]);
    const mine = (await request(http).get('/account/rfqs').set(buyer).expect(200)).body;
    expect(mine).toHaveLength(1);
    expect(mine[0].quotes.map((q: any) => [q.company, q.shipsFrom, q.label])).toEqual([[null, null, 'BuySense quotation A'], [null, null, 'BuySense quotation B']]);
    expect(mine[0].quotes[0]).toMatchObject({ unitPrice: 95, notes: 'Price includes packing' });
    expect(JSON.stringify(mine)).not.toMatch(/Chairs|Desks|"unitPrice":85|"unitPrice":80/);
    const best = mine[0].comparison.quotes[mine[0].comparison.bestIndex];
    expect(best.total).toBe(1940);
    await request(http).post(`/account/rfqs/${rid}/quotes/${q2}/proceed`).set(other).expect(404);

    sent.length = 0;
    const go = await request(http).post(`/account/rfqs/${rid}/quotes/${q1}/proceed`).set(buyer).expect(200);
    expect(go.body.message).toMatch(/Nothing has been charged/);
    await request(http).post(`/account/rfqs/${rid}/quotes/${q1}/proceed`).set(buyer).expect(400);
    expect(sent.map((m) => m.to)).toEqual(['sales@chairs.test']);
    expect(sent[0].text).toMatch(/not an order yet/);
    const act = (await db.query(`SELECT kind, title FROM owner_actions WHERE dedupe_key=$1`, [`rfq-proceed-${q1}`])).rows[0];
    expect(act.kind).toBe('agreement'); expect(act.title).toMatch(/our 1940\.00 USD \(supplier Chairs Co 1740\.00\)/);
    // One RFQ commission at the standard 1% on goods value (85 × 20, no tax or shipping): expected, not revenue.
    const fee = (await db.query(`SELECT commission_kind, commission_rate::float r, commission_amount::float a, commission_ref FROM rfq_quotes WHERE id=$1`, [q1])).rows[0];
    expect(fee).toMatchObject({ commission_kind: 'rfq', r: 0.01, a: 17 });
    expect(fee.commission_ref).toMatch(/supplier terms 2026-12-17 accepted/);
    expect((await db.query(`SELECT reason FROM owner_actions WHERE dedupe_key=$1`, [`rfq-proceed-${q1}`])).rows[0].reason).toMatch(/Expected commission: 1\.00% of 1700\.00 = 17\.00 USD/);
    const after = (await request(http).get('/account/rfqs').set(buyer).expect(200)).body[0];
    expect(after.active).toBe(false);
    expect(after.quotes.find((q: any) => q.id === q1)).toMatchObject({ status: 'accepted', company: null }); // owner 31 Dec: no name before the order is final
    expect(JSON.stringify(after)).not.toMatch(/Chairs Co/);
    expect((await db.query(`SELECT count(*)::int n FROM orders`)).rows[0].n).toBe(0);
    // The RFQ is closed for further quotes.
    await request(http).post(`/supplier/rfqs/${rid}/quote`).set(sup2).send({ ...base, unitPrice: 70 }).expect(404);
  });
});

describe('supplier outreach opt-out', () => {
  it('opening the link only asks (scanners open links); the button POST suppresses; bad token refused; one-click POST works', async () => {
    await db.query(`INSERT INTO partner_prospects (kind, name, website, host, discovered_by, contact_email, status) VALUES ('wholesaler','Zed','https://zed.test','zed.test','A20','sales@zed.test','contacted')`);
    await request(http).get('/outreach/stop?e=sales@zed.test&t=wrong').expect(400);
    await request(http).post('/outreach/stop?e=sales@zed.test&t=wrong').expect(400);
    const t = outreachStopToken(process.env, 'sales@zed.test');
    const page = await request(http).get(`/outreach/stop?e=${encodeURIComponent('Sales@Zed.test')}&t=${t}`).expect(200);
    expect(page.text).toContain('Stop BuySense emails?');
    expect(page.text).toContain('method="post"');
    expect((await db.query(`SELECT 1 FROM outreach_suppressions WHERE email='sales@zed.test'`)).rowCount).toBe(0);
    expect((await db.query(`SELECT status FROM partner_prospects WHERE host='zed.test'`)).rows[0].status).toBe('contacted');
    const done = await request(http).post(`/outreach/stop?e=${encodeURIComponent('sales@zed.test')}&t=${t}`).set('Accept', 'text/html').expect(200);
    expect(done.text).toContain('You are unsubscribed');
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='sales@zed.test'`)).rows[0].reason).toBe('opt_out');
    expect((await db.query(`SELECT status FROM partner_prospects WHERE host='zed.test'`)).rows[0].status).toBe('not_suitable');
    const oneClick = await request(http).post(`/outreach/stop?e=sales@zed.test&t=${t}`).type('form').send('List-Unsubscribe=One-Click').expect(200);
    expect(oneClick.body).toEqual({ ok: true });
  });
});

describe('US supplier items in the shop (owner item 10)', () => {
  it('eligibility rules', () => {
    expect(shopEligible({ ships_from: 'US', currency_code: 'USD', us_shipping: 6, moq: 1 }).ok).toBe(true);
    expect(shopEligible({ ships_from: 'CN', currency_code: 'USD', us_shipping: 6, moq: 1 }).reason).toMatch(/not US/);
    expect(shopEligible({ ships_from: 'US', currency_code: 'EUR', us_shipping: 6, moq: 1 }).reason).toMatch(/USD/);
    expect(shopEligible({ ships_from: 'US', currency_code: 'USD', us_shipping: null, moq: 1 }).reason).toMatch(/us_shipping/);
    expect(shopEligible({ ships_from: 'US', currency_code: 'USD', us_shipping: 6, moq: 5 }).reason).toMatch(/minimum order/);
  });

  it('owner records the dropship agreement → US items enter the pricing pipeline; catalogue changes follow; off withdraws', async () => {
    const sup = await account('orders@usgoods.test');
    const reg = await request(http).post('/supplier/register').set(sup).send({ company: 'US Goods LLC', contactName: 'Pat', country: 'US', website: 'https://usgoods.test', kind: 'wholesaler', shipsTo: ['US'], acceptTerms: true }).expect(201);
    const csv = 'sku,title,category,unit_price,currency,moq,lead_days,stock,ships_from,us_shipping\n'
      + 'U1,Stainless water bottle 750 ml,Kitchen,6.50,USD,1,2,40,US,4.95\n'
      + 'U2,Bamboo desk organiser,Office,9.00,USD,1,3,,US,5.50\n'
      + 'U3,Ceramic mug set,Kitchen,7.00,USD,12,3,100,US,6\n'
      + 'U4,Phone stand,Electronics,3.00,USD,1,5,100,CN,2\n'
      + 'U5,Notebook A5,Office,2.00,USD,1,2,100,US,\n';
    expect(parseCatalog('sku,title,unit_price,currency,us_shipping\nZ,x,1,USD,-1\n').errors[0]).toMatch(/us_shipping/);
    expect((await request(http).put('/supplier/catalog').set(sup).send({ csv }).expect(200)).body).toMatchObject({ saved: 5, shop: null });

    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner2@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner2@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    const id = reg.body.id;
    await request(http).post(`/admin/procurement/suppliers/${id}/shop/on`).set(auth).send({ agreement: 'email 18 Dec: blind ship' }).expect(400); // not verified yet
    await request(http).post(`/admin/procurement/suppliers/${id}/verify`).set(auth).send({ note: 'Website and US address checked' }).expect(200);
    await request(http).post(`/admin/procurement/suppliers/${id}/shop/on`).set(auth).send({ agreement: 'Email 18 Dec: blind ship to US customers' }).expect(400); // terms not accepted
    await request(http).post('/supplier/terms/accept').set(sup).send({ version: '2026-12-17', accept: true }).expect(200);
    await request(http).post(`/admin/procurement/suppliers/${id}/shop/on`).set(auth).send({ agreement: 'ok' }).expect(400); // agreement note required
    await request(http).post(`/admin/procurement/suppliers/${id}/shop/on`).set(sup).send({ agreement: 'email 18 Dec: blind ship, returns 30 days' }).expect(401);
    const on = (await request(http).post(`/admin/procurement/suppliers/${id}/shop/on`).set(auth).send({ agreement: 'Email 18 Dec: blind ship to US customers, prices held 30 days, returns 30 days' }).expect(200)).body;
    expect(on.shop).toMatchObject({ listed: 2, imported: 2, withdrawn: 0, skippedCount: 3 });
    expect(on.shop.skipped.map((x: any) => x.sku).sort()).toEqual(['U3', 'U4', 'U5']);
    const offers = (await db.query(`SELECT o.source_product_id sku, o.model, o.status, o.country_code, o.price::float price, o.shipping_price::float ship, o.delivery_info,
        (o.cost_breakdown->'fixed'->>'supplierCost')::float cost, p.status pstatus, s.name supplier
      FROM offers o JOIN products p ON p.id=o.product_id JOIN suppliers s ON s.id=(SELECT supplier_id FROM product_feeds WHERE merchant_name=o.source_merchant)
      WHERE o.source_merchant LIKE 'US Goods LLC%' ORDER BY 1`)).rows;
    expect(offers).toHaveLength(2);
    expect(offers[0]).toMatchObject({ sku: 'U1', model: 'dropship', status: 'pending', country_code: 'US', price: 0, cost: 6.5, ship: 4.95, pstatus: 'research' });
    expect(offers[0].delivery_info).toMatch(/US supplier within about 2 days/);
    expect(offers[0].supplier).toMatch(/^US Goods LLC/);
    const sl = (await request(http).get('/admin/procurement/suppliers').set(auth).expect(200)).body.find((x: any) => x.id === id);
    expect(sl).toMatchObject({ shop_listing: 'on', us_items: 2, shop_live: 0 });
    expect((await request(http).get('/supplier/me').set(sup).expect(200)).body.supplier).toMatchObject({ shop_listing: 'on', rfq_alerts: true });
    await request(http).put('/supplier/alerts').set(sup).send({ on: 'no' }).expect(400);
    await request(http).put('/supplier/alerts').set(sup).send({ on: false }).expect(200);
    expect((await request(http).get('/supplier/me').set(sup).expect(200)).body.supplier.rfq_alerts).toBe(false);

    // Supplier updates the catalogue: U2 dropped, U1 cost up → U2 leaves the shop, U1 cost follows (price stays ours: A15 reprices).
    const up = (await request(http).put('/supplier/catalog').set(sup).send({ csv: 'sku,title,unit_price,currency,moq,lead_days,stock,ships_from,us_shipping\nU1,Stainless water bottle 750 ml,7.25,USD,1,2,40,US,4.95\nU2,Bamboo desk organiser,9,USD,1,3,,CN,5.5\n' }).expect(200)).body;
    expect(up.shop).toMatchObject({ listed: 1, withdrawn: 1 });
    expect((await db.query(`SELECT (cost_breakdown->'fixed'->>'supplierCost')::float c FROM offers WHERE source_product_id='U1' AND source_merchant LIKE 'US Goods LLC%'`)).rows[0].c).toBe(7.25);
    expect((await db.query(`SELECT status FROM offers WHERE source_product_id='U2' AND source_merchant LIKE 'US Goods LLC%'`)).rows[0].status).toBe('stale');

    // Off (or suspending the supplier) withdraws everything; audit kept.
    expect((await request(http).post(`/admin/procurement/suppliers/${id}/shop/off`).set(auth).send({}).expect(200)).body.shop.withdrawn).toBe(1);
    expect((await db.query(`SELECT count(*)::int n FROM offers WHERE source_merchant LIKE 'US Goods LLC%' AND status <> 'stale'`)).rows[0].n).toBe(0);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action IN ('supplier_shop_on','supplier_shop_off')`)).rows[0].n).toBe(2);
  });
});

describe('supplier commission rates (owner item 8)', () => {
  it('admin sets an agreed rate only inside the owner ranges and with a written-agreement note; audited', async () => {
    const id = (await db.query(`SELECT id FROM supplier_accounts WHERE company='Chairs Co'`)).rows[0].id;
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner3@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner3@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    await request(http).post(`/admin/procurement/suppliers/${id}/rates`).set(auth).send({ rfqPercent: 1.5, agreement: 'email 19 Dec 2026' }).expect(400); // above 1%
    await request(http).post(`/admin/procurement/suppliers/${id}/rates`).set(auth).send({ businessPercent: 0.5, agreement: 'email 19 Dec 2026' }).expect(400); // below 1%
    await request(http).post(`/admin/procurement/suppliers/${id}/rates`).set(auth).send({ rfqPercent: 0.75 }).expect(400); // no agreement note
    const ok = (await request(http).post(`/admin/procurement/suppliers/${id}/rates`).set(auth).send({ rfqPercent: 0.75, agreement: 'email 19 Dec 2026: 0.75% RFQ for 12 months' }).expect(200)).body;
    expect(ok).toMatchObject({ rfqRate: 0.0075, businessRate: 0.015 });
    const row = (await db.query(`SELECT rfq_rate::float, rate_agreement_ref FROM supplier_accounts WHERE id=$1`, [id])).rows[0];
    expect(row).toMatchObject({ rfq_rate: 0.0075, rate_agreement_ref: 'email 19 Dec 2026: 0.75% RFQ for 12 months' });
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='supplier_rates_set'`)).rows[0].n).toBe(1);
    // Back to standard.
    expect((await request(http).post(`/admin/procurement/suppliers/${id}/rates`).set(auth).send({}).expect(200)).body.rfqRate).toBe(0.01);
  });
});

describe('division revenue (pending commission is not revenue)', () => {
  it('commission counts only after paid + delivered + 30 days, net of refunds; synthetic never counts', async () => {
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner4@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner4@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    const q = (await db.query(`SELECT id FROM rfq_quotes WHERE status='accepted' AND commission_kind='rfq'`)).rows[0].id;
    const rev = async () => (await request(http).get('/admin/divisions/revenue').set(auth).expect(200)).body;
    expect(await rev()).toEqual([expect.objectContaining({ source: 'rfq_commission_expected', expected: 17, revenue: 0 })]);
    await request(http).post(`/admin/procurement/rfq-orders/${q}/delivered`).set(auth).send({}).expect(400); // not paid yet
    await request(http).post(`/admin/procurement/rfq-orders/${q}/confirmed`).set(auth).send({ evidence: 'email', ref: 'x' }).expect(400); // GMV log: PO, invoice or supplier confirmation only
    await request(http).post(`/admin/procurement/rfq-orders/${q}/confirmed`).set(auth).send({ evidence: 'purchase_order', ref: 'PO-4471' }).expect(200);
    await request(http).post(`/admin/procurement/rfq-orders/${q}/confirmed`).set(auth).send({ evidence: 'invoice', ref: 'INV-1' }).expect(400); // once
    expect((await db.query(`SELECT gmv_evidence, gmv_evidence_ref FROM rfq_quotes WHERE id=$1`, [q])).rows[0]).toEqual({ gmv_evidence: 'purchase_order', gmv_evidence_ref: 'PO-4471' });
    await request(http).post(`/admin/procurement/rfq-orders/${q}/paid`).set(auth).send({}).expect(200);
    await request(http).post(`/admin/procurement/rfq-orders/${q}/delivered`).set(auth).send({}).expect(200);
    expect((await rev()).every((r: any) => r.source === 'rfq_commission_expected')).toBe(true); // inside the return window
    await request(http).post(`/admin/procurement/rfq-orders/${q}/refund`).set(auth).send({ amount: 5000 }).expect(400); // more than goods value
    await request(http).post(`/admin/procurement/rfq-orders/${q}/refund`).set(auth).send({ amount: 200 }).expect(200);
    await request(http).post(`/admin/procurement/rfq-orders/${q}/cancelled`).set(auth).send({}).expect(400); // delivered: refund, not cancel
    await db.query(`UPDATE rfq_quotes SET delivered_at = now() - interval '31 days', buyer_paid_at = now() - interval '35 days' WHERE id=$1`, [q]);
    const earned = await rev();
    expect(earned).toEqual([expect.objectContaining({ source: 'rfq_commission', revenue: 15, expected: 0, transactions: 1 })]); // 17 - 1% of 200
    await db.query(`UPDATE rfq_quotes SET is_synthetic=true WHERE id=$1`, [q]);
    expect(await rev()).toEqual([]);
    await db.query(`UPDATE rfq_quotes SET is_synthetic=false WHERE id=$1`, [q]);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action LIKE 'rfq_order_%'`)).rows[0].n).toBe(4);
  });
});

describe('supplier terms version 2026-12-21 (owner 21 Dec 2026: no % in the contract, fees agreed project by project)', () => {
  it('new suppliers accept the per-project terms; earlier suppliers keep theirs until they accept; deal fees 0.5% to 10% with a written reference', async () => {
    process.env.SUPPLIER_TERMS_TODAY = '2026-12-22';
    try {
      const fresh = await account('new@gears.test');
      await request(http).post('/supplier/register').set(fresh).send({ company: 'Gears Pvt Ltd', contactName: 'Ravi', country: 'IN', acceptTerms: true }).expect(201);
      const me = (await request(http).get('/supplier/me').set(fresh).expect(200)).body.terms;
      expect(me).toMatchObject({ current: '2026-12-21', accepted: false, upcoming: null, rates: { rfq: null, business: null, indiaDesk: null }, rfqFeePerRequest: true, feeModelPerDeal: true, currentPerDeal: true });
      await request(http).post('/supplier/terms/accept').set(fresh).send({ version: '2026-12-17', accept: true }).expect(400); // superseded for new acceptances
      expect((await request(http).post('/supplier/terms/accept').set(fresh).send({ version: '2026-12-21', accept: true }).expect(200)).body.version).toBe('2026-12-21');

      // Chairs Co accepted 2026-12-17 and keeps it until it accepts the new version (no forced re-acceptance).
      const chairs = (await db.query(`SELECT id, terms_version FROM supplier_accounts WHERE company='Chairs Co'`)).rows[0];
      expect(chairs.terms_version).toBe('2026-12-17');

      await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner2027@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
      const l = await request(http).post('/auth/login').send({ email: 'owner2027@x.test', password: 'correct horse battery staple' }).expect(200);
      const auth = { Authorization: `Bearer ${l.body.token}` };
      const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
      await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
      const gears = (await db.query(`SELECT id FROM supplier_accounts WHERE company='Gears Pvt Ltd'`)).rows[0].id;
      // Verifying needs no fee at all.
      await request(http).post(`/admin/procurement/suppliers/${gears}/verify`).set(auth).send({ note: 'website and GST checked' }).expect(200);
      // A business-deal fee agreed in writing: 0.5% to 10% (the old 1-2% limit is gone); the RFQ fee is set on each request.
      expect((await request(http).post(`/admin/procurement/suppliers/${gears}/rates`).set(auth).send({ businessPercent: 5, agreement: 'email 21 Dec: 5% on the Acme deal' }).expect(200)).body)
        .toMatchObject({ termsVersion: '2026-12-21', businessRate: 0.05 });
      await request(http).post(`/admin/procurement/suppliers/${gears}/rates`).set(auth).send({ businessPercent: 12, agreement: 'email 21 Dec: too high' }).expect(400);
      expect((await request(http).post(`/admin/procurement/suppliers/${gears}/rates`).set(auth).send({ rfqPercent: 1.5, agreement: 'email 21 Dec' }).expect(400)).body.message).toMatch(/set on each request/);
      // The 2026 supplier still gets its own version's ranges: 0.75% RFQ is fine there.
      expect((await request(http).post(`/admin/procurement/suppliers/${chairs.id}/rates`).set(auth).send({ rfqPercent: 0.75, agreement: 'email 5 Jan 2027: renewal 0.75% RFQ' }).expect(200)).body)
        .toMatchObject({ termsVersion: '2026-12-17', rfqRate: 0.0075 });
    } finally { process.env.SUPPLIER_TERMS_TODAY = '2026-12-17'; }
  });
});

let campaignsAdmin: Record<string, string> = {};
describe('buyer email campaigns (daily tactics, 18 Dec)', () => {
  it('admin sets campaigns inside the outreach countries, no links, audited; the outreach summary shows them with results', async () => {
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner-campaigns@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner-campaigns@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    campaignsAdmin = auth;
    const seeded = (await request(http).get('/admin/procurement/outreach').set(auth).expect(200)).body.buyers;
    expect(seeded.campaigns.map((c: any) => c.id)).toEqual(['india-2027-sourcing', 'packaging-january']);
    expect(seeded.campaignStats).toEqual([]);
    const c = { id: 'mro-q1', from: '2026-12-21', to: '2026-12-27', countries: ['US'], segments: ['MRO and industrial supplies buyers'], subject: 'Q1 MRO budget? Compare 3 quotes first',
      lead: 'If your Q1 maintenance and industrial supply budgets are being set now, send one request for quotation and compare verified quotes by landed cost.' };
    await request(http).put('/admin/procurement/buyer-campaigns').send([c]).expect(401);
    await request(http).put('/admin/procurement/buyer-campaigns').set(auth).send([{ ...c, countries: ['DE'] }]).expect(400); // not an outreach country (no EU)
    await request(http).put('/admin/procurement/buyer-campaigns').set(auth).send([{ ...c, lead: `${c.lead} See https://example.com` }]).expect(400);
    await request(http).put('/admin/procurement/buyer-campaigns').set(auth).send([c, c]).expect(400);
    await request(http).put('/admin/procurement/buyer-campaigns').set(auth).send([{ ...c, from: '2026-12-30' }]).expect(400);
    await request(http).put('/admin/procurement/buyer-campaigns').set(auth).send([c]).expect(200);
    expect((await request(http).get('/admin/procurement/outreach').set(auth).expect(200)).body.buyers.campaigns).toEqual([c]);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='buyer_campaigns_set'`)).rows[0].n).toBe(1);
  });
});

describe('supplier catalogue link (D19k)', () => {
  it('reads a supplier price-list link now and daily; refuses private hosts, non-https and HTML; follows checked redirects', async () => {
    const { setFeedFetchForTests, syncDueCatalogFeeds } = await import('@gacp/db');
    const pages: Record<string, { status: number; body?: string; location?: string }> = {
      'https://feeds.example.test/prices.csv': { status: 200, body: 'sku,title,unit_price,currency,moq\nL1,Kraft mailer box 30cm,0.42,USD,500\nL2,Kraft mailer box 40cm,0.61,USD,500\n' },
      'https://feeds.example.test/page': { status: 200, body: '<!doctype html><html><body>Login</body></html>' },
      'https://docs.example.test/pub?output=csv': { status: 307, location: 'https://feeds.example.test/prices.csv' },
      'https://docs.example.test/to-private': { status: 302, location: 'https://intranet.example.test/p.csv' },
    };
    const hits: string[] = [];
    setFeedFetchForTests(async (u) => { hits.push(u); const p = pages[u] ?? { status: 404 };
      return { ok: p.status < 300, status: p.status, headers: { get: (n: string) => (n === 'location' ? p.location ?? null : null) }, text: async () => p.body ?? '' }; },
    async (host) => host.endsWith('.example.test') && !host.startsWith('intranet.'));

    const sup = await account('sales@boxes.test');
    await request(http).post('/supplier/register').set(sup).send({ company: 'Boxes Co', contactName: 'Ana', country: 'IN', kind: 'manufacturer', categories: ['packaging'], acceptTerms: true }).expect(201);
    const id = (await db.query(`SELECT id FROM supplier_accounts WHERE company='Boxes Co'`)).rows[0].id;

    expect((await request(http).put('/supplier/catalog/link').set(sup).send({ url: 'http://feeds.example.test/prices.csv' }).expect(400)).body.message).toMatch(/https/);
    expect((await request(http).put('/supplier/catalog/link').set(sup).send({ url: 'https://intranet.example.test/p.csv' }).expect(400)).body.message).toMatch(/public website/);
    expect((await request(http).put('/supplier/catalog/link').set(sup).send({ url: 'https://u:p@feeds.example.test/prices.csv' }).expect(400)).body.message).toMatch(/password/);
    expect(hits).toEqual([]); // nothing fetched for refused links

    const html = (await request(http).put('/supplier/catalog/link').set(sup).send({ url: 'https://feeds.example.test/page' }).expect(200)).body;
    expect(html).toMatchObject({ ok: false, result: { saved: 0 } }); expect(html.result.errors[0]).toMatch(/web page, not a CSV/);
    const bad = (await request(http).put('/supplier/catalog/link').set(sup).send({ url: 'https://docs.example.test/to-private' }).expect(200)).body;
    expect(bad.result.errors[0]).toMatch(/redirects to an address we cannot read/);
    expect(hits).not.toContain('https://intranet.example.test/p.csv');

    const ok = (await request(http).put('/supplier/catalog/link').set(sup).send({ url: 'https://docs.example.test/pub?output=csv' }).expect(200)).body;
    expect(ok).toMatchObject({ ok: true, url: 'https://docs.example.test/pub?output=csv', result: { ok: true, saved: 2 } });
    expect((await request(http).get('/supplier/catalog').set(sup).expect(200)).body.map((i: any) => i.sku).sort()).toEqual(['L1', 'L2']);
    const me = (await request(http).get('/supplier/me').set(sup).expect(200)).body.supplier;
    expect(me.catalog_feed_url).toBe('https://docs.example.test/pub?output=csv'); expect(me.catalog_feed_result).toMatchObject({ ok: true, saved: 2 });

    // Daily: not due yet; once over 23 hours old the worker reads it again and picks up the new price.
    expect(await syncDueCatalogFeeds(db)).toMatchObject({ synced: 0, failed: 0 });
    pages['https://feeds.example.test/prices.csv'].body = 'sku,title,unit_price,currency,moq\nL1,Kraft mailer box 30cm,0.39,USD,500\n';
    await db.query(`UPDATE supplier_accounts SET catalog_feed_synced_at = now() - interval '24 hours' WHERE id=$1`, [id]);
    expect(await syncDueCatalogFeeds(db)).toMatchObject({ synced: 1, failed: 0, supplierIds: [id] });
    expect((await db.query(`SELECT unit_price::float p FROM supplier_catalog_items WHERE supplier_id=$1 AND sku='L1'`, [id])).rows[0].p).toBe(0.39);

    await request(http).put('/supplier/catalog/link').set(sup).send({ url: null }).expect(200);
    expect((await db.query(`SELECT catalog_feed_url FROM supplier_accounts WHERE id=$1`, [id])).rows[0].catalog_feed_url).toBeNull();
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action LIKE 'supplier_catalog_link_%'`)).rows[0].n).toBe(4);
  });
});

describe('RFQ fee set per request (owner 18 Dec 2026, card "Yes, fee set per RFQ"; terms 2026-12-18)', () => {
  it('owner states the fee on each RFQ; suppliers see it before quoting; it is kept on the quote and used for the commission; never raised after a quote', async () => {
    process.env.SUPPLIER_TERMS_TODAY = '2026-12-19';
    try {
      const lab = await account('rfq@testlab.test');
      await request(http).post('/supplier/register').set(lab).send({ company: 'Test Lab Inc', contactName: 'Lee', country: 'US', kind: 'other', categories: ['product testing'], acceptTerms: true }).expect(201);
      const me = (await request(http).get('/supplier/me').set(lab).expect(200)).body.terms;
      expect(me).toMatchObject({ current: '2026-12-18', rfqFeePerRequest: true, rates: { rfq: null, business: 0.015 } });
      await request(http).post('/supplier/terms/accept').set(lab).send({ version: '2026-12-18', accept: true }).expect(200);
      const labId = (await db.query(`SELECT id FROM supplier_accounts WHERE company='Test Lab Inc'`)).rows[0].id;
      await db.query(`UPDATE supplier_accounts SET status='verified', decided_at=now() WHERE id=$1`, [labId]);
      const rid = (await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, needed_by, company, active, confirmed_at)
        VALUES ('qa@maker.test','Drop test to ASTM D4169 for 10 cartons','testing',5000,'USD','US','c9','s9','business',1, current_date + 30,'Maker Inc',true,now()) RETURNING id`)).rows[0].id;

      const base = { quantity: 1, currency: 'USD', leadDays: 7, validUntil: new Date(Date.now() + 7 * 86400_000).toISOString().slice(0, 10) };
      const open0 = (await request(http).get('/supplier/rfqs').set(lab).expect(200)).body.find((r: any) => r.id === rid);
      expect(open0.fee_rate).toBeNull();
      expect((await request(http).post(`/supplier/rfqs/${rid}/quote`).set(lab).send({ ...base, unitPrice: 1200 }).expect(400)).body.message).toMatch(/not stated its fee/);

      await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner-fee@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
      const l = await request(http).post('/auth/login').send({ email: 'owner-fee@x.test', password: 'correct horse battery staple' }).expect(200);
      const auth = { Authorization: `Bearer ${l.body.token}` };
      const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
      await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
      expect((await request(http).get('/admin/procurement/rfqs').set(auth).expect(200)).body.find((r: any) => r.id === rid)).toMatchObject({ fee_rate: null, quotes: 0 });
      await request(http).put(`/admin/procurement/rfqs/${rid}/fee`).send({ percent: 4 }).expect(401);
      await request(http).put(`/admin/procurement/rfqs/${rid}/fee`).set(auth).send({ percent: 12 }).expect(400);
      await request(http).put(`/admin/procurement/rfqs/${rid}/fee`).set(auth).send({ percent: 0.2 }).expect(400);
      expect((await request(http).put(`/admin/procurement/rfqs/${rid}/fee`).set(auth).send({ percent: 4 }).expect(200)).body.feeRate).toBe(0.04);

      expect((await request(http).get('/supplier/rfqs').set(lab).expect(200)).body.find((r: any) => r.id === rid).fee_rate).toBe(0.04);
      const q = (await request(http).post(`/supplier/rfqs/${rid}/quote`).set(lab).send({ ...base, unitPrice: 1200, shipping: 60 }).expect(201)).body;
      expect(q.feeRate).toBe(0.04);
      // After a quote the fee can only go down, and a lower fee also applies to the quote already sent.
      expect((await request(http).put(`/admin/procurement/rfqs/${rid}/fee`).set(auth).send({ percent: 5 }).expect(400)).body.message).toMatch(/only be lowered/);
      await request(http).put(`/admin/procurement/rfqs/${rid}/fee`).set(auth).send({ percent: null }).expect(400);
      await request(http).put(`/admin/procurement/rfqs/${rid}/fee`).set(auth).send({ percent: 3 }).expect(200);
      expect((await db.query(`SELECT fee_rate_shown::float f FROM rfq_quotes WHERE id=$1`, [q.id])).rows[0].f).toBe(0.03);
      // Admin cannot set a per-supplier RFQ rate under this version.
      expect((await request(http).post(`/admin/procurement/suppliers/${labId}/rates`).set(auth).send({ rfqPercent: 1, agreement: 'email 19 Dec 2026' }).expect(400)).body.message).toMatch(/set on each request/);

      const buyer = await account('qa@maker.test');
      await request(http).post(`/admin/procurement/rfq-quotes/${q.id}/our-price`).set(auth).send({ unitPrice: 1300 }).expect(200); // owner 31 Dec: our price first
      await request(http).post(`/account/rfqs/${rid}/quotes/${q.id}/proceed`).set(buyer).expect(200);
      const row = (await db.query(`SELECT commission_kind, commission_rate::float r, commission_amount::float a, commission_ref FROM rfq_quotes WHERE id=$1`, [q.id])).rows[0];
      expect(row).toMatchObject({ commission_kind: 'rfq', r: 0.03, a: 36 }); // 3% of 1200 (tax and shipping excluded)
      expect(row.commission_ref).toBe(`fee stated on RFQ ${rid}, accepted by quoting (terms 2026-12-18)`);
      expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='rfq_fee_set'`)).rows[0].n).toBe(2);
    } finally { process.env.SUPPLIER_TERMS_TODAY = '2026-12-17'; }
  });
});

describe('supplier form fixes (owner 18 Dec 2026: country dropdowns, PDF/Excel catalogue)', () => {
  it('country must be a real ISO country; ship-to accepts a whole region (over 50 countries)', async () => {
    const s = await account('sales@worldwide.test');
    expect((await request(http).post('/supplier/register').set(s).send({ company: 'Globe Ltd', contactName: 'Jo', country: 'EU', acceptTerms: true }).expect(400)).body.message).toMatch(/Choose a country/);
    const europe = (await import('@gacp/core')).COUNTRY_REGIONS.find((r: any) => r.id === 'europe')!.codes;
    await request(http).post('/supplier/register').set(s).send({ company: 'Globe Ltd', contactName: 'Jo', country: 'us', shipsTo: [...europe, 'US', 'CA', 'MX'], acceptTerms: true }).expect(201);
    const row = (await db.query(`SELECT country_code, ships_to FROM supplier_accounts WHERE company='Globe Ltd'`)).rows[0];
    expect(row.country_code).toBe('US');
    expect(row.ships_to.length).toBe(europe.length + 3);
    // Owner 19 Dec: registration is confirmed by email (site mailer, info@).
    const thanks = sent.find((m) => m.to === 'sales@worldwide.test');
    expect(thanks?.subject).toMatch(/thank you for registering Globe Ltd/);
    expect(thanks?.text).toMatch(/We will verify your company/);
  });

  it('PDF and .xls catalogues are stored for the team (owner action), checked by signature, and the owner marks them added', async () => {
    const s = await account('sales@pdfcat.test');
    await request(http).put('/supplier/catalog/file?name=list.pdf').set(s).set('content-type', 'application/pdf').send(Buffer.from('%PDF-1.4 x')).expect(403); // not registered
    await request(http).post('/supplier/register').set(s).send({ company: 'PDF Cat Co', contactName: 'Al', country: 'IN', acceptTerms: true }).expect(201);
    expect((await request(http).put('/supplier/catalog/file?name=list.pdf').set(s).set('content-type', 'application/pdf').send(Buffer.from('not a pdf')).expect(400)).body.message).toMatch(/not a real PDF/);
    expect((await request(http).put('/supplier/catalog/file?name=list.exe').set(s).set('content-type', 'application/pdf').send(Buffer.from('%PDF-1.4 x')).expect(400)).body.message).toMatch(/\.pdf/);
    const pdf = (await request(http).put('/supplier/catalog/file?name=Price%20list%202027.pdf').set(s).set('content-type', 'application/pdf').send(Buffer.from('%PDF-1.4\nprices')).expect(201)).body;
    expect(pdf.name).toBe('Price list 2027.pdf');
    const xls = Buffer.concat([Buffer.from([0xd0, 0xcf, 0x11, 0xe0, 0xa1, 0xb1, 0x1a, 0xe1]), Buffer.from('rest')]);
    await request(http).put('/supplier/catalog/file?name=old.xls').set(s).set('content-type', 'application/vnd.ms-excel').send(xls).expect(201);
    const mine = (await request(http).get('/supplier/catalog/files').set(s).expect(200)).body;
    expect(mine.map((f: any) => f.status)).toEqual(['received', 'received']);
    expect(mine[0]).not.toHaveProperty('bytes');
    expect((await db.query(`SELECT count(*)::int n FROM owner_actions WHERE dedupe_key LIKE 'supplier-catalog-file-%' AND status='open'`)).rows[0].n).toBe(2);

    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner-files@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner-files@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    await request(http).get('/admin/procurement/catalog-files').expect(401);
    const list = (await request(http).get('/admin/procurement/catalog-files').set(auth).expect(200)).body;
    const f = list.find((x: any) => x.id === pdf.id);
    expect(f).toMatchObject({ company: 'PDF Cat Co', status: 'received', content_type: 'application/pdf' });
    const dl = await request(http).get(`/admin/procurement/catalog-files/${pdf.id}/download`).set(auth).expect(200);
    expect(dl.headers['content-disposition']).toBe('attachment; filename="Price list 2027.pdf"');
    expect(Buffer.from(dl.body).toString('latin1')).toContain('%PDF-1.4');
    await request(http).put(`/admin/procurement/catalog-files/${pdf.id}`).set(auth).send({ status: 'added', note: '12 items added' }).expect(200);
    expect((await request(http).get('/supplier/catalog/files').set(s).expect(200)).body.find((x: any) => x.id === pdf.id)).toMatchObject({ status: 'added', status_note: '12 items added' });
    expect((await db.query(`SELECT status FROM owner_actions WHERE dedupe_key=$1`, [`supplier-catalog-file-${pdf.id}`])).rows[0].status).toBe('done');
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='catalog_file_added'`)).rows[0].n).toBe(1);
  });
});

describe('sales agents per country (owner 23 Dec 09:02 UTC)', () => {
  it('admin adds hand-found agents as partner leads; own-site email only, country rules, duplicates and opt-outs skipped; stop replies suppressed', async () => {
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner-agents@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner-agents@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by) VALUES ('sales@sent.example','Hello there','A body of twenty characters or more','test')`);
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('info@stopped.example','opt_out')`);
    const row = (o: Record<string, unknown>) => ({ country: 'ng', name: 'Lagos Agents Ltd', website: 'https://www.lagosagents.example', email: 'Sales@LagosAgents.example', sourceUrl: 'https://lagosagents.example/contact', needs: ['solar mini-grid components', 'school solar systems'], ...o });
    const r = (await request(http).post('/admin/procurement/partners/import').set(auth).send({ rows: [
      row({}),
      row({ name: 'Dup', website: 'https://lagosagents.example', email: 'other@lagosagents.example' }),
      row({ name: 'Paris Agent', country: 'FR', website: 'https://paris.example', sourceUrl: 'https://paris.example/c', email: 'a@paris.example' }),
      row({ name: 'Karachi Agent', country: 'PK', website: 'https://k.example', sourceUrl: 'https://k.example/c', email: 'a@k.example' }),
      row({ name: 'Directory copy', website: 'https://dir.example', sourceUrl: 'https://businesslist.example/dir', email: 'a@dir.example' }),
      row({ name: 'Sent before', website: 'https://sent.example', sourceUrl: 'https://sent.example/c', email: 'sales@sent.example' }),
      row({ name: 'Opted out', website: 'https://stopped.example', sourceUrl: 'https://stopped.example/c', email: 'info@stopped.example' }),
      { country: 'TZ' },
    ] }).expect(200)).body;
    expect(r.added).toBe(1);
    expect(r.skipped).toEqual([
      { row: 2, reason: 'company already in our lists' }, { row: 3, reason: "FR: we don't email businesses there" }, { row: 4, reason: "PK: we don't email businesses there" },
      { row: 5, reason: "the email must come from a page on the agent's own website" }, { row: 6, reason: 'already emailed from info@' }, { row: 7, reason: 'opted out earlier' }, { row: 8, reason: 'invalid name' }]);
    expect((await db.query(`SELECT audience, country_code, host, contact_email, contact_source, needs, discovered_by, status FROM buyer_prospects WHERE host='lagosagents.example'`)).rows[0])
      .toEqual({ audience: 'channel_partner', country_code: 'NG', host: 'lagosagents.example', contact_email: 'sales@lagosagents.example', contact_source: 'https://lagosagents.example/contact', needs: ['solar mini-grid components', 'school solar systems'], discovered_by: 'admin-agent', status: 'prospect' });
    await request(http).post('/admin/procurement/suppress').set(auth).send({ email: 'Sales@LagosAgents.example' }).expect(200);
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='sales@lagosagents.example'`)).rows[0].reason).toBe('replied_stop');
    expect((await db.query(`SELECT status FROM buyer_prospects WHERE host='lagosagents.example'`)).rows[0].status).toBe('not_suitable');
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action IN ('partner_agents_import','outreach_suppress')`)).rows[0].n).toBe(2);
    await request(http).post('/admin/procurement/partners/import').send({ rows: [row({})] }).expect(401);
  });
});

let handAdmin: Record<string, string> = {};
describe('PR B: buyers found by hand by the deal desk (chain handover H4, 24 Dec)', () => {
  it('imports them as hand-found, marks known companies contacted, keeps stated needs separate from our own reading', async () => {
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner-handbuyers@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner-handbuyers@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    handAdmin = auth; // reused by the PR C test (logins are rate-limited)
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, discovered_by) VALUES ('Known Co','https://known-hb.example','known-hb.example','AE','food','info@known-hb.example','A37')`);
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, discovered_by, status) VALUES ('Replied Co','https://replied-hb.example','replied-hb.example','KE','food','A37','replied')`);
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('stop@optout-hb.example','opt_out')`);
    const r = (await request(http).post('/admin/procurement/buyers/import').set(auth).send({ rows: [
      { country: 'ae', name: 'Gulf Rice Trading', website: 'https://www.gulfrice-hb.example/about', email: 'Purchase@GulfRice-hb.example', emailedOn: '2026-12-23',
        need: '1121 sella rice', level: 'asked', quantity: '25 MT', sourceUrl: 'https://tradeboard.example/req/1', seenOn: '2026-12-17', sheet: 'DD11', segment: 'Food importers' },
      { country: 'MP', name: 'Solar Works', website: 'https://solar-hb.example', email: 'info@solar-hb.example', emailedOn: '2026-12-24', need: 'solar glass', sheet: 'DD12' },
      { country: 'AE', name: 'Known Co', website: 'https://known-hb.example', email: 'info@known-hb.example', emailedOn: '2026-12-24', need: 'sona masoori rice', level: 'asked', sourceUrl: 'https://known-hb.example/rfq', seenOn: '2026-12-22' },
      { country: 'KE', name: 'Replied Co', website: 'https://replied-hb.example', emailedOn: '2026-12-24', email: 'a@replied-hb.example' },
      { country: 'GB', name: 'Opted Out Ltd', website: 'https://optout-hb.example', email: 'stop@optout-hb.example', emailedOn: '2026-12-24' },
      { country: 'AE', name: 'Gulf Rice again', website: 'https://gulfrice-hb.example' },
      { country: 'AE', name: 'No proof', website: 'https://noproof-hb.example', need: 'rice', level: 'asked' },
      { country: 'AE', name: 'Linky', website: 'https://linky-hb.example', need: 'see https://x.example' },
      { country: 'PK', name: 'Karachi Co', website: 'https://k-hb.example' },
      { country: 'AE', name: 'Later', website: 'https://later-hb.example', email: 'a@later-hb.example', emailedOn: '2999-01-01' },
      { country: 'AE', name: 'No address', website: 'https://noaddr-hb.example', emailedOn: '2026-12-24' },
    ] }).expect(200)).body;
    expect(r).toMatchObject({ added: 3, updated: 2, asked: 2 });
    expect(r.skipped).toEqual([
      { row: 6, reason: 'same company twice in this paste' }, { row: 7, reason: 'a stated need needs the item, the page it was posted on and the date seen' },
      { row: 8, reason: 'links, addresses or markup in the need, quantity or trade' }, { row: 9, reason: 'PK: not a country we work with' },
      { row: 10, reason: 'date in the future' }, { row: 11, reason: 'emailed on a date but no address given' }]);
    const got = async (host: string) => (await db.query(`SELECT discovered_by, status, contact_email, contact_source, segment, needs, need_level, need_product, need_quantity, need_source_url,
        to_char(need_seen_on, 'YYYY-MM-DD') seen, to_char(last_contacted_at, 'YYYY-MM-DD') contacted FROM buyer_prospects WHERE host=$1`, [host])).rows[0];
    expect(await got('gulfrice-hb.example')).toEqual({ discovered_by: 'hand-found', status: 'contacted', contact_email: 'purchase@gulfrice-hb.example', contact_source: 'deal desk DD11',
      segment: 'food importers', needs: ['1121 sella rice'], need_level: 'asked', need_product: '1121 sella rice', need_quantity: '25 MT', need_source_url: 'https://tradeboard.example/req/1', seen: '2026-12-17', contacted: '2026-12-23' });
    // Our own reading ("likely") never becomes a stated request.
    expect(await got('solar-hb.example')).toMatchObject({ discovered_by: 'hand-found', status: 'contacted', needs: ['solar glass'], need_level: 'general', need_product: null, need_source_url: null });
    // A company A37 already had: marked contacted so it isn't emailed twice, need added; a reply is never undone.
    expect(await got('known-hb.example')).toMatchObject({ discovered_by: 'A37', status: 'contacted', need_level: 'asked', need_product: 'sona masoori rice', contacted: '2026-12-24' });
    expect((await got('replied-hb.example')).status).toBe('replied');
    expect((await got('optout-hb.example')).status).toBe('not_suitable');
    expect((await db.query(`SELECT data FROM audit_logs WHERE action='hand_found_buyers_import'`)).rows[0].data).toEqual({ added: 3, updated: 2, asked: 2, skipped: 6 });
    await request(http).post('/admin/procurement/buyers/import').send({ rows: [{ country: 'AE', name: 'X Co', website: 'https://x-hb.example' }] }).expect(401);
  });
});

describe('D22g open buyer requests on /supplier (coordinator 23 Dec)', () => {
  it('counts RFQs, open tenders and asked leads only; never contracts won, closing tenders or tender duplicates', async () => {
    const before = (await request(http).get('/supplier/open-requests').expect(200)).body;
    await db.query(`INSERT INTO open_tenders (source, external_id, country_code, title, closes_at) VALUES
      ('t','or1','TZ','Cement bags', now() + interval '10 days'), ('t','or2','TZ','Bricks', now() + interval '1 day')`);
    const tid = (await db.query(`SELECT id FROM open_tenders WHERE external_id='or1'`)).rows[0].id;
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, discovered_by, need_level, need_product, need_seen_on, tender_id) VALUES
      ('A','https://or-a.example','or-a.example','MV','hotels','t','asked','resort linen', current_date, NULL),
      ('B','https://or-b.example','or-b.example','TZ','cement','t','asked','cement bags', current_date, $1),
      ('C','https://or-c.example','or-c.example','KE','roads','t','awarded','bitumen', current_date, NULL)`, [tid]);
    const after = (await request(http).get('/supplier/open-requests').expect(200)).body;
    expect(after.tenders - before.tenders).toBe(1);
    expect(after.asked - before.asked).toBe(1);
    expect(after.total).toBe(after.rfqs + after.tenders + after.asked);
  });
});

describe('PR C: pause, resume and remove suppliers; delete or archive business requests (owner 24 Dec 2026)', () => {
  it('resume puts a paused supplier back; remove is final, withdraws open quotes and keeps them on record', async () => {
    const auth = handAdmin;
    const su = (await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('prc-supplier@x.test','x',false) RETURNING id`)).rows[0].id;
    const sid = (await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, kind, status, public_page, rfq_alerts) VALUES ($1,'PRC Maker','IN','Ravi','manufacturer','verified',true,true) RETURNING id`, [su])).rows[0].id;
    await request(http).post(`/admin/procurement/suppliers/${sid}/resume`).set(auth).send({}).expect(400);
    await request(http).post(`/admin/procurement/suppliers/${sid}/suspend`).set(auth).send({ note: 'checking' }).expect(200);
    expect((await request(http).post(`/admin/procurement/suppliers/${sid}/resume`).set(auth).send({}).expect(200)).body.status).toBe('verified');
    const s1 = (await db.query(`SELECT status, status_note, public_page FROM supplier_accounts WHERE id=$1`, [sid])).rows[0];
    expect(s1).toMatchObject({ status: 'verified', status_note: 'checking', public_page: true });

    const rid = (await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, company, active, confirmed_at)
      VALUES ('b-prc@buyer.test','200 steel racks','racks',5000,'USD','AE','cprc','sprc','business',200,'Buyer AE',true,now()) RETURNING id`)).rows[0].id;
    const qid = (await db.query(`INSERT INTO rfq_quotes (request_id, supplier_id, unit_price, quantity, currency_code, lead_days, valid_until) VALUES ($1,$2,20,200,'USD',10,current_date + 10) RETURNING id`, [rid, sid])).rows[0].id;
    await request(http).post(`/admin/procurement/suppliers/${sid}/remove`).set(auth).send({ note: 'no' }).expect(400);
    await request(http).post(`/admin/procurement/suppliers/${sid}/remove`).set(auth).send({ note: 'fake company' }).expect(200);
    const s2 = (await db.query(`SELECT status, public_page, rfq_alerts, shop_listing FROM supplier_accounts WHERE id=$1`, [sid])).rows[0];
    expect(s2).toMatchObject({ status: 'removed', public_page: false, rfq_alerts: false, shop_listing: 'off' });
    expect((await db.query(`SELECT status FROM rfq_quotes WHERE id=$1`, [qid])).rows[0].status).toBe('withdrawn');
    await request(http).post(`/admin/procurement/suppliers/${sid}/verify`).set(auth).send({ note: 'checked again' }).expect(400);
    await request(http).post(`/admin/procurement/suppliers/${sid}/resume`).set(auth).send({}).expect(400);

    // RFQs: one with a quote is kept (archive only); one with nothing attached can be deleted, with a typed confirm.
    const spam = (await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, kind, quantity, active)
      VALUES ('spam@x.test','buy cheap followers','spam',1,'USD','cspam','sspam','business',1,true) RETURNING id`)).rows[0].id;
    const list = (await request(http).get('/admin/procurement/rfqs/manage').set(auth).expect(200)).body;
    expect(list.find((r: any) => r.id === rid)).toMatchObject({ supplier_quotes: 1, our_quotes: 0, confirmed: true });
    expect(list.find((r: any) => r.id === spam)).toMatchObject({ supplier_quotes: 0, confirmed: false });
    await request(http).post(`/admin/procurement/rfqs/${spam}/delete`).set(auth).send({ reason: 'spam' }).expect(400);
    expect((await request(http).post(`/admin/procurement/rfqs/${rid}/delete`).set(auth).send({ confirm: 'DELETE', reason: 'old' }).expect(400)).body.message).toMatch(/Archive it instead/);
    await request(http).post(`/admin/procurement/rfqs/${spam}/delete`).set(auth).send({ confirm: 'DELETE', reason: 'spam' }).expect(200);
    expect((await db.query(`SELECT count(*)::int n FROM shopping_requests WHERE id=$1`, [spam])).rows[0].n).toBe(0);
    await request(http).post(`/admin/procurement/rfqs/${rid}/archive`).set(auth).send({ reason: 'buyer went quiet' }).expect(200);
    const a = (await db.query(`SELECT active, archived_at IS NOT NULL archived, archived_note FROM shopping_requests WHERE id=$1`, [rid])).rows[0];
    expect(a).toMatchObject({ active: false, archived: true, archived_note: 'buyer went quiet' });
    expect((await db.query(`SELECT count(*)::int n FROM rfq_quotes WHERE id=$1`, [qid])).rows[0].n).toBe(1);
    expect((await request(http).get('/admin/procurement/rfqs/manage').set(auth).expect(200)).body.find((r: any) => r.id === rid)).toBeUndefined();
    await request(http).post(`/admin/procurement/rfqs/${rid}/archive`).set(auth).send({ reason: 'again' }).expect(404);
    const acts = (await db.query(`SELECT action FROM audit_logs WHERE subject_id IN ($1,$2,$3) ORDER BY at`, [sid, rid, spam])).rows.map((r) => r.action);
    expect(acts).toEqual(expect.arrayContaining(['supplier_suspend', 'supplier_resume', 'supplier_remove', 'rfq_deleted', 'rfq_archived']));
  });
});

describe('outreach breakdown by version and by country (25 Dec)', () => {
  it('counts sent, bounced and replied per version and emails per day and country, admin only', async () => {
    const auth = campaignsAdmin; // the signed-in admin from the campaigns test (login is rate-limited)
    await request(http).get('/admin/procurement/outreach/breakdown').expect(401);
    const b1 = (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, discovered_by) VALUES ('BD One','https://bd1.example','bd1.example','KE','food','a@bd1.example','A37') RETURNING id`)).rows[0].id;
    const b2 = (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, discovered_by) VALUES ('BD Two','https://bd2.example','bd2.example','GH','food','b@bd2.example','A37') RETURNING id`)).rows[0].id;
    const out = (pid: string, to: string, subject: string, ago: string, campaign: string | null = null) => db.query(
      `INSERT INTO outreach_log (buyer_prospect_id, direction, status, subject, to_email, step, created_by, sent_at, campaign) VALUES ($1,'out','sent',$2,$3,0,'A37', now() - $4::interval, $5)`, [pid, subject, to, ago, campaign]);
    await out(b1, 'a@bd1.example', 'Sourcing rice for Kenya this quarter', '3 days');
    await out(b1, 'a@bd1.example', 'Re: Sourcing rice for Kenya this quarter', '1 day');
    await out(b2, 'b@bd2.example', 'Anything else', '2 days', 'packaging-january');
    await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, status, subject, created_by, created_at) VALUES ($1,'in','received','Re: hello','A18', now() - interval '12 hours')`, [b1]);
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('b@bd2.example','bounce') ON CONFLICT DO NOTHING`);
    const r = (await request(http).get('/admin/procurement/outreach/breakdown?days=7').set(auth).expect(200)).body;
    const v = (name: string) => r.byVersion.find((x: any) => x.audience === 'buyer' && x.version === name);
    expect(v('Sourcing rice for Kenya')).toMatchObject({ sent: 2, first_emails: 1, bounced: 0, replied: 1 });
    expect(v('packaging-january')).toMatchObject({ sent: 1, first_emails: 1, bounced: 1, replied: 0 });
    const ke = r.byCountryDay.filter((x: any) => x.audience === 'buyer' && x.country === 'KE').reduce((a: number, x: any) => a + x.sent, 0);
    expect(ke).toBe(2);
    expect(JSON.stringify(r)).not.toContain('@');
  });
});

describe('buyer outreach country share (2 Jan 2027, GMV day mix: no country above 40%)', () => {
  it('admin sets or clears the cap; it never switches outreach on; audited', async () => {
    const auth = campaignsAdmin;
    await request(http).post('/admin/procurement/buyer-outreach/country-share').send({ percent: 40 }).expect(401);
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":false}'::jsonb WHERE key='buyer_outreach'`);
    await request(http).post('/admin/procurement/buyer-outreach/country-share').set(auth).send({ percent: 2 }).expect(400);
    expect((await request(http).post('/admin/procurement/buyer-outreach/country-share').set(auth).send({ percent: 40 }).expect(200)).body.countryShare).toBe(0.4);
    const v = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0].value;
    expect(v).toMatchObject({ countryShare: 0.4, enabled: false });
    expect((await request(http).post('/admin/procurement/buyer-outreach/country-share').set(auth).send({ percent: null }).expect(200)).body.countryShare).toBeNull();
    expect((await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0].value).not.toHaveProperty('countryShare');
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='buyer_outreach_country_share'`)).rows[0].n).toBe(2);
  });
});
