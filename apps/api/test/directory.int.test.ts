import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

// Admin → Directory (owner 18 Dec 2026): every supplier, customer, business and lead across the five divisions, with details.
// Records below are synthetic test rows in a throw-away schema.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';

const { migrate, seed } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
const { totp, hashPassword, encrypt } = await import('../dist/security.js');
let db: pg.Pool; let app: any; let http: any; let auth: Record<string, string>;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
  const l = await request(http).post('/auth/login').send({ email: 'owner@x.test', password: 'correct horse battery staple' }).expect(200);
  auth = { Authorization: `Bearer ${l.body.token}` };
  const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
  await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);

  // Shop: one account holder with an address, one guest with a paid order, one synthetic order (must not show).
  const buyer = (await db.query(`INSERT INTO users (email, display_name, phone, country_code, email_verified_at) VALUES ('ann@buyer.test','Ann','+1 555','US',now()) RETURNING id`)).rows[0].id;
  await db.query(`INSERT INTO buyer_addresses (user_id, label, address_enc, is_default) VALUES ($1,'Home',$2,true)`, [buyer, encrypt(JSON.stringify({ line1: '1 Main St', city: 'Austin' }))]);
  await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, status, idempotency_key, paid_at) VALUES ('Guest@Shop.test','US','USD',40,40,'paid','k1',now())`);
  await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, status, idempotency_key, paid_at, is_synthetic) VALUES ('fake@shop.test','US','USD',99,99,'paid','k2',now(),true)`);
  // Supplier account (not a customer), supplier lead with an outreach email, crawler company, buyer lead, RFQ, AI request, API key, waitlist.
  const su = (await db.query(`INSERT INTO users (email) VALUES ('sales@maker.test') RETURNING id`)).rows[0].id;
  const pid = (await db.query(`INSERT INTO partner_prospects (kind, name, website, host, country_code, discovered_by, contact_email, status) VALUES ('manufacturer','Maker Co','https://maker.test','maker.test','IN','A20','sales@maker.test','contacted') RETURNING id`)).rows[0].id;
  await db.query(`INSERT INTO outreach_log (prospect_id, direction, subject, body, status, created_by, to_email, sent_at) VALUES ($1,'out','Hello','Body text','sent','A37','sales@maker.test',now())`, [pid]);
  await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, kind, status, prospect_id) VALUES ($1,'Maker Co','IN','Ravi','manufacturer','pending',$2)`, [su, pid]);
  await db.query(`INSERT INTO partner_prospects (kind, name, website, host, discovered_by) VALUES ('affiliate_programme','Some Programme','https://aff.test','aff.test','A16')`);
  await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, role, status, contact_email) VALUES ('sam','U1','Acme Pack','https://acmepack.test','acmepack.test','US','supplier','found','info@acmepack.test'),
    ('sam','U2','=Evil Corp','https://evil.test','evil.test','US','buyer','queued',NULL)`);
  await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, discovered_by, contact_email, status) VALUES ('Big Retail','https://big.test','big.test','US','home and gift retailers','A20','buy@big.test','replied')`);
  await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, kind, company, quantity, confirm_token, stop_token, confirmed_at, active) VALUES ('buy@big.test','500 gift boxes','gift boxes',3,'USD','business','Big Retail',500,'c1','s1',now(),true),
    ('ann@buyer.test','quiet headphones','headphones',80,'USD','personal',NULL,NULL,'c2','s2',now(),true)`);
  await db.query(`UPDATE shopping_requests SET source='watch' WHERE confirm_token='c2'`);
  await db.query(`INSERT INTO api_keys (user_id, name, prefix, key_hash) VALUES ($1,'n8n','bs_abc','h1')`, [buyer]);
  await db.query(`INSERT INTO division_waitlist (division, feature, email, company) VALUES ('ai','pro','ann@buyer.test',NULL),('business','group','buy@big.test','Big Retail')`);
});
afterAll(async () => { await app?.close(); await db?.end(); });

describe('admin directory (owner 18 Dec 2026)', () => {
  it('an archived duplicate guide answers with the guide that replaced it; other unpublished ones stay hidden (S16.5)', async () => {
    await db.query(`INSERT INTO articles (slug, kind, title, body_md, status, published_at, verification) VALUES ('guide-new','buying_guide','New','x','published',now(),'{}'),
      ('guide-old','buying_guide','Old','x','archived',now(),'{"replacedBy":"guide-new"}'), ('guide-gone','buying_guide','Gone','x','archived',now(),'{}'), ('guide-draft','buying_guide','Draft','x','rejected',NULL,'{"replacedBy":"guide-new"}')`);
    expect((await request(http).get('/catalog/articles/guide-new').expect(200)).body.slug).toBe('guide-new');
    expect((await request(http).get('/catalog/articles/guide-old').expect(200)).body.slug).toBe('guide-new');
    await request(http).get('/catalog/articles/guide-gone').expect(404);
    await request(http).get('/catalog/articles/guide-draft').expect(404);
    expect((await request(http).get('/catalog/articles').expect(200)).body.articles.map((a: any) => a.slug)).toEqual(['guide-new']);
  });

  it('needs an admin session', async () => {
    await request(http).get('/admin/directory/summary').expect(401);
    await request(http).get('/admin/directory/suppliers').expect(401);
  });

  it('summary counts real rows per division and points each figure at its list', async () => {
    const s = (await request(http).get('/admin/directory/summary').set(auth).expect(200)).body;
    const tile = (div: string, label: string) => s.divisions.find((d: any) => d.code === div).tiles.find((t: any) => t.label === label);
    expect(s.divisions.map((d: any) => d.name)).toEqual(['Shop', 'Business', 'AI', 'RFQ', 'API']);
    expect(tile('shop', 'Paid orders').value).toBe(1); // synthetic order excluded
    expect(tile('shop', 'Customer accounts').value).toBe(1); // supplier user is not a customer
    expect(tile('business', 'Buyer leads replied')).toMatchObject({ value: 1, list: 'buyer_leads', filter: { status: 'replied' } });
    expect(tile('rfq', 'Registered suppliers').value).toBe(1);
    expect(tile('rfq', 'Supplier leads').value).toBe(1); // affiliate programme counted under Shop instead
    expect(tile('rfq', 'Companies with published email').value).toBe(1);
    expect(tile('ai', 'Price Watches').value).toBe(1);
    expect(tile('api', 'Active API keys').value).toBe(1);
    expect(s.lists.map((l: any) => l.key)).toContain('companies');
  });

  it('lists with search, filters and paging; bad filters are rejected', async () => {
    const c = (await request(http).get('/admin/directory/customers').set(auth).expect(200)).body;
    expect(c.rows.map((r: any) => r.email).sort()).toEqual(['ann@buyer.test', 'guest@shop.test']);
    expect(c.rows.find((r: any) => r.email === 'guest@shop.test')).toMatchObject({ status: 'guest', paid_orders: 1, spent: 'USD 40.00' });
    const found = (await request(http).get('/admin/directory/companies?status=found').set(auth).expect(200)).body;
    expect(found.total).toBe(1); expect(found.rows[0].contact_email).toBe('info@acmepack.test');
    expect((await request(http).get('/admin/directory/companies?q=acme').set(auth).expect(200)).body.total).toBe(1);
    expect((await request(http).get('/admin/directory/companies?q=%25').set(auth).expect(200)).body.total).toBe(0); // % is literal
    expect((await request(http).get('/admin/directory/supplier_leads').set(auth).expect(200)).body.rows[0]).toMatchObject({ name: 'Maker Co', emails_sent: 1, registered: 'pending' });
    expect((await request(http).get('/admin/directory/waitlist?division=ai').set(auth).expect(200)).body.total).toBe(1);
    await request(http).get('/admin/directory/companies?status=DROP').set(auth).expect(400);
    await request(http).get('/admin/directory/companies?status=nope').set(auth).expect(400);
    await request(http).get('/admin/directory/users').set(auth).expect(404);
    await request(http).get('/admin/directory/constructor').set(auth).expect(404);
    expect((await request(http).get('/admin/directory/companies?page=5').set(auth).expect(200)).body).toMatchObject({ rows: [], total: 2 });
  });

  it('record detail brings linked data and is audited', async () => {
    const d = (await request(http).get('/admin/directory/customers/ann@buyer.test').set(auth).expect(200)).body;
    expect(d.related.addresses).toEqual([{ label: 'Home', isDefault: true, line1: '1 Main St', city: 'Austin' }]);
    expect(d.related.requests).toHaveLength(1);
    const lead = (await request(http).get('/admin/directory/supplier_leads').set(auth)).body.rows[0];
    const ld = (await request(http).get(`/admin/directory/supplier_leads/${lead.id}`).set(auth).expect(200)).body;
    expect(ld.related.outreach[0]).toMatchObject({ subject: 'Hello', to_email: 'sales@maker.test', status: 'sent' });
    const rfq = (await request(http).get('/admin/directory/rfqs').set(auth)).body.rows[0];
    expect((await request(http).get(`/admin/directory/rfqs/${rfq.id}`).set(auth).expect(200)).body.record.company).toBe('Big Retail');
    // 24 Dec: the request's confirmation email, as the mail log has it (sent, failed or skipped, with the error)
    await db.query(`INSERT INTO email_log (kind, to_email, subject, status, error, related_id) VALUES ('request_confirm', 'buy@bigretail.test', 'Confirm your RFQ', 'failed', '550 mailbox unavailable', $1)`, [rfq.id]);
    const det = (await request(http).get(`/admin/directory/rfqs/${rfq.id}`).set(auth).expect(200)).body;
    expect(det.related.emails).toEqual([expect.objectContaining({ kind: 'request_confirm', status: 'failed', error: '550 mailbox unavailable' })]);
    const conf = (await request(http).get('/admin/emails/confirmations?days=7').set(auth).expect(200)).body;
    expect(conf.byStatus).toContainEqual({ kind: 'request_confirm', status: 'failed', n: 1 });
    expect(conf.recent[0]).toMatchObject({ status: 'failed', request_kind: 'business', request_missing: false });
    expect(conf.noEmail.map((r: { id: string }) => r.id)).not.toContain(rfq.id);
    await request(http).get('/admin/emails/confirmations').expect(401);
    await request(http).get('/admin/directory/suppliers/not-a-uuid').set(auth).expect(400);
    await request(http).get('/admin/directory/suppliers/00000000-0000-0000-0000-000000000000').set(auth).expect(404);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='directory_view'`)).rows[0].n).toBe(4);
  });

  it('CSV export escapes formulas and is audited', async () => {
    const r = await request(http).get('/admin/directory/companies/export.csv').set(auth).expect(200);
    expect(r.headers['content-type']).toMatch(/text\/csv/);
    expect(r.text.split('\r\n')[0]).toMatch(/^id,name,website/);
    expect(r.text).toContain("'=Evil Corp");
    expect((await db.query(`SELECT data FROM audit_logs WHERE action='directory_export'`)).rows[0].data.rows).toBe(2);
  });

  it('stops, closes or deletes records where the owner may (owner 24 Dec 2026), and keeps the rest', async () => {
    const lead = (await db.query(`SELECT id FROM buyer_prospects WHERE host='big.test'`)).rows[0].id;
    await request(http).post(`/admin/directory/buyer_leads/${lead}/action`).send({ action: 'stop', reason: 'x' }).expect(401);
    await request(http).post(`/admin/directory/buyer_leads/${lead}/action`).set(auth).send({ action: 'stop', reason: 'x' }).expect(400);
    await request(http).post(`/admin/directory/buyer_leads/${lead}/action`).set(auth).send({ action: 'delete', reason: 'not a fit' }).expect(400);
    const d = (await request(http).get(`/admin/directory/buyer_leads/${lead}`).set(auth).expect(200)).body;
    expect(d.action).toMatchObject({ action: 'stop' });
    await request(http).post(`/admin/directory/buyer_leads/${lead}/action`).set(auth).send({ action: 'stop', reason: 'not a fit' }).expect(200);
    expect((await db.query(`SELECT status FROM buyer_prospects WHERE id=$1`, [lead])).rows[0].status).toBe('not_suitable');
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='buy@big.test'`)).rows[0].reason).toBe('owner');
    const key = (await db.query(`SELECT id FROM api_keys WHERE prefix='bs_abc'`)).rows[0].id;
    await request(http).post(`/admin/directory/developers/${key}/action`).set(auth).send({ action: 'revoke', reason: 'abuse' }).expect(200);
    expect((await db.query(`SELECT status FROM api_keys WHERE id=$1`, [key])).rows[0].status).toBe('revoked');
    const w = (await db.query(`SELECT id FROM division_waitlist WHERE division='ai'`)).rows[0].id;
    await request(http).post(`/admin/directory/waitlist/${w}/action`).set(auth).send({ action: 'delete', reason: 'test entry' }).expect(200);
    expect((await db.query(`SELECT count(*)::int n FROM division_waitlist WHERE id=$1`, [w])).rows[0].n).toBe(0);
    await request(http).post(`/admin/directory/waitlist/${w}/action`).set(auth).send({ action: 'delete', reason: 'test entry' }).expect(404);
    const ai = (await db.query(`SELECT id FROM shopping_requests WHERE confirm_token='c2'`)).rows[0].id;
    await request(http).post(`/admin/directory/ai_requests/${ai}/action`).set(auth).send({ action: 'close', reason: 'buyer asked' }).expect(200);
    expect((await db.query(`SELECT active FROM shopping_requests WHERE id=$1`, [ai])).rows[0].active).toBe(false);
    // customers (orders) and business requests have no action here
    await request(http).post(`/admin/directory/customers/${encodeURIComponent('ann@buyer.test')}/action`).set(auth).send({ action: 'delete', reason: 'test' }).expect(400);
    expect((await request(http).get(`/admin/directory/customers/${encodeURIComponent('ann@buyer.test')}`).set(auth).expect(200)).body.action).toBeNull();
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action LIKE 'directory_%' AND action <> 'directory_export'`)).rows[0].n).toBeGreaterThanOrEqual(4);
  });

  it('counts visits and requests per own product page (24 Dec 2026)', async () => {
    await db.query(`INSERT INTO page_views_daily (day, path, source, country_code, views) VALUES (current_date, '/our-products/moringa-powder', 'direct', 'IN', 3),
      (current_date, '/our-products/moringa-powder', 'google', 'IN', 2), (current_date, '/our-products', 'direct', 'IN', 9)`);
    const ins = (email: string, text: string, details: string, src: string | null, camp: string | null, confirmed: boolean) => db.query(`INSERT INTO shopping_requests
      (email, request_text, terms, currency_code, kind, quantity, details, utm_source, utm_campaign, confirm_token, stop_token, confirmed_at)
      VALUES ($1,$2,$2,'INR','business',10,$3,$4,$5,md5(random()::text),md5(random()::text),$6)`, [email, text, details, src, camp, confirmed ? new Date() : null]);
    await ins('a@shop.test', 'Moringa Powder', 'Quantity: 20 kg\nCity: Pune\nProduct page: /our-products/moringa-powder', 'our-products', 'moringa-powder', true);
    await ins('b@shop.test', 'Moringa Powder', 'Quantity: 10 kg\nCity: Delhi\nProduct page: /our-products/moringa-powder', 'facebook', 'c04-post', false);
    await ins('c@shop.test', 'TEST moringa', 'Product page: /our-products/moringa-powder', 'our-products', 'moringa-powder', false);
    const r = (await request(http).get('/admin/own-product-pages?days=7').set(auth).expect(200)).body;
    expect(r.views).toEqual([{ slug: 'moringa-powder', views: 5, from_outside: 2 }]);
    expect(r.requests).toEqual([expect.objectContaining({ slug: 'moringa-powder', requests: 2, confirmed: 1 })]);
    await request(http).get('/admin/own-product-pages').expect(401);
    const list = (await request(http).get('/admin/directory/rfqs?q=Moringa').set(auth).expect(200)).body;
    expect(list.rows.map((x: { utm_campaign: string }) => x.utm_campaign)).toContain('moringa-powder');
  });

  it('evening agent report: one line per agent, numbers only, no-result agents first (owner 24 Dec 2026)', async () => {
    const codes = (await db.query(`SELECT code FROM agent_definitions WHERE enabled AND NOT paused AND state NOT IN ('disabled','waiting_dependency') ORDER BY code LIMIT 3`)).rows.map((r: { code: string }) => r.code);
    expect(codes.length).toBe(3);
    const [good, empty, broken] = codes;
    await db.query(`INSERT INTO agent_runs (agent_code, trigger, status, finished_at, summary) VALUES
      ($1,'schedule','succeeded',now(),'{"emailsSent":4,"durationMs":900,"remaining":12,"to":"x@y.test"}'),
      ($1,'schedule','succeeded',now(),'{"emailsSent":3}'),
      ($2,'schedule','succeeded',now(),'{"emailsSent":0}'),
      ($3,'schedule','failed',now(),'{}')`, [good, empty, broken]);
    await db.query(`UPDATE agent_runs SET error='SMTP 550 for buyer@shop.test at https://x.test/a?token=abc' WHERE agent_code=$1 AND status='failed'`, [broken]);
    const r = (await request(http).get('/admin/agents/evening-report').set(auth).expect(200)).body;
    const by = Object.fromEntries(r.agents.map((a: { code: string }) => [a.code, a]));
    expect(by[good]).toMatchObject({ status: 'result', runs24: 2, results: { emailsSent: 7 }, backlog: { remaining: 12 } });
    expect(by[good].results.durationMs).toBeUndefined();
    expect(by[empty].status).toBe('no_result');
    expect(by[broken]).toMatchObject({ status: 'failing', fails24: 1 });
    expect(by[broken].lastError).not.toContain('buyer@shop.test'); expect(by[broken].lastError).not.toContain('abc');
    expect(JSON.stringify(r)).not.toContain('x@y.test');
    const order = r.agents.map((a: { status: string }) => a.status);
    expect(order.indexOf('failing')).toBeLessThan(order.indexOf('result'));
    expect(r.agents.length).toBe(Number((await db.query(`SELECT count(*)::int n FROM agent_definitions`)).rows[0].n));
    await request(http).get('/admin/agents/evening-report').expect(401);
  });

  it('campaign visits by tag and source (24 Dec 2026)', async () => {
    await db.query(`INSERT INTO page_views_campaign_daily (day, campaign, source, path, views) VALUES (current_date,'c01-beat-my-quotation','instagram','/rfq/new',2),
      (current_date,'c01-beat-my-quotation','facebook','/rfq/new',1), (current_date - 30,'c48-emergency-supplier','facebook','/rfq/new',5)`);
    const r = (await request(http).get('/admin/campaign-visits?days=7').set(auth).expect(200)).body;
    expect(r.rows.map((x: { campaign: string; source: string; views: number }) => [x.campaign, x.source, x.views])).toEqual([['c01-beat-my-quotation', 'instagram', 2], ['c01-beat-my-quotation', 'facebook', 1]]);
    await request(http).get('/admin/campaign-visits').expect(401);
  });
});
