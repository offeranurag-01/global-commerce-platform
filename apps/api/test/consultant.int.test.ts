import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

// Sales and import consultant programme (owner 21 Dec 2026, D21g).
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';

const { migrate, seed, setMailTransportForTests } = await import('@gacp/db');
const { CONSULTANT_TERMS } = await import('@gacp/core');
const { createApp } = await import('../dist/main.js');
const { totp, hashPassword } = await import('../dist/security.js');
let db: pg.Pool; let app: any; let http: any;
const sent: any[] = [];

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
  process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
});
afterAll(async () => { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; await app?.close(); await db?.end(); });

describe('consultant programme', () => {
  const body = { name: 'Priya Rao', company: 'Rao Import Advisory', email: 'Priya@RaoImports.test', country: 'AE', website: 'https://raoimports.test', speciality: 'food ingredients into the Gulf', acceptTerms: true, termsVersion: CONSULTANT_TERMS.version };

  it('sign-up needs accepted current terms; gives a code, an owner action and a welcome email; a repeat never reveals the code', async () => {
    expect((await request(http).get('/consultants/terms').expect(200)).body.sections.length).toBeGreaterThan(2);
    await request(http).post('/consultants').send({ ...body, acceptTerms: false }).expect(400);
    await request(http).post('/consultants').send({ ...body, termsVersion: '2020-01-01' }).expect(400);
    await request(http).post('/consultants').send({ ...body, hp: 'bot' }).expect(400);
    const r = await request(http).post('/consultants').send({ ...body, utmSource: 'LinkedIn', utmCampaign: 'c10-sales-partners' }).expect(201);
    expect((await db.query(`SELECT utm_source, utm_campaign FROM consultant_accounts`)).rows).toEqual([{ utm_source: 'linkedin', utm_campaign: 'c10-sales-partners' }]);
    expect(r.body.code).toMatch(/^[A-HJ-NP-Z2-9]{8}$/);
    const row = (await db.query(`SELECT id, email, status, terms_version FROM consultant_accounts WHERE code=$1`, [r.body.code])).rows[0];
    expect(row).toMatchObject({ email: 'priya@raoimports.test', status: 'pending', terms_version: CONSULTANT_TERMS.version });
    expect((await db.query(`SELECT 1 FROM owner_actions WHERE dedupe_key=$1 AND status='open'`, [`consultant-verify-${row.id}`])).rowCount).toBe(1);
    const mail = sent.find((m) => m.to === 'priya@raoimports.test');
    expect(mail.text).toContain(r.body.code);
    expect(mail.text).toContain(`/rfq/new?ref=${r.body.code}`);
    expect(mail.text).toContain('24-48 hours');
    expect(mail.text).not.toMatch(/20 minutes/);
    expect(mail.text).not.toMatch(/\d+\s*%/);
    expect(mail.text).toContain('agreed with you in writing');
    const again = await request(http).post('/consultants').send(body).expect(201);
    expect(again.body).toEqual({ ok: true, alreadyRegistered: true });
  });

  it('an RFQ sent with the consultant link is linked to them; an unknown or rejected code is ignored', async () => {
    const c = (await db.query(`SELECT id, code FROM consultant_accounts LIMIT 1`)).rows[0];
    const rfq = { email: 'buyer@gulf-foods.test', company: 'Gulf Foods', product: 'moringa powder', quantity: 500, maxUnitPrice: 12, currency: 'USD', country: 'AE' };
    const a = await request(http).post('/rfq').send({ ...rfq, ref: c.code }).expect(201);
    expect((await db.query(`SELECT consultant_id FROM shopping_requests WHERE id=$1`, [a.body.id])).rows[0].consultant_id).toBe(c.id);
    const b = await request(http).post('/rfq').send({ ...rfq, ref: 'NOSUCH99' }).expect(201);
    expect((await db.query(`SELECT consultant_id FROM shopping_requests WHERE id=$1`, [b.body.id])).rows[0].consultant_id).toBeNull();
    const confirm = sent.find((m) => m.to === 'buyer@gulf-foods.test');
    expect(confirm.text).toContain('within 24-48 hours');
    expect(confirm.text).not.toMatch(/20 minutes/);
  });

  it('a consultant can send a plain requirement without an RFQ; linked, sent to A41, acknowledged only to their own email', async () => {
    const c = (await db.query(`SELECT id, code, email FROM consultant_accounts LIMIT 1`)).rows[0];
    await request(http).post('/consultants/requirement').send({ code: c.code, requirement: 'short' }).expect(400);
    await request(http).post('/consultants/requirement').send({ code: 'NOSUCH99', requirement: 'Organic moringa powder for a Dubai food brand, samples first' }).expect(400);
    const before = sent.length;
    const r = await request(http).post('/consultants/requirement').send({ code: c.code.toLowerCase(), client: 'Gulf Foods', country: 'AE', requirement: 'Organic moringa powder for a Dubai food brand, samples first' }).expect(201);
    const e = (await db.query(`SELECT consultant_id, email, subject, body FROM customer_enquiries WHERE id=$1`, [r.body.id])).rows[0];
    expect(e).toMatchObject({ consultant_id: c.id, email: c.email });
    expect(e.body).toContain('Gulf Foods');
    expect((await db.query(`SELECT 1 FROM agent_tasks WHERE agent_code='A41' AND dedupe_key=$1`, [`a41-enquiry:${r.body.id}`])).rowCount).toBe(1);
    expect(sent.length).toBe(before + 1);
    expect(sent.at(-1).to).toBe(c.email);
    expect(sent.at(-1).text).toContain('24-48 hours');
  });

  it('owner verifies only with a note; list shows linked RFQs; verify closes the owner action and emails the consultant', async () => {
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner@x.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
    const l = await request(http).post('/auth/login').send({ email: 'owner@x.test', password: 'correct horse battery staple' }).expect(200);
    const auth = { Authorization: `Bearer ${l.body.token}` };
    const e = await request(http).post('/auth/mfa/enrol').set(auth).expect(200);
    await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
    await request(http).get('/admin/consultants').expect(401);
    const list = (await request(http).get('/admin/consultants').set(auth).expect(200)).body;
    expect(list).toHaveLength(1);
    expect(list[0].rfqs).toBe(1);
    expect(list[0].requirements).toBe(1);
    const id = list[0].id;
    await request(http).post(`/admin/consultants/${id}/verify`).set(auth).send({}).expect(400);
    await request(http).post(`/admin/consultants/${id}/promote`).set(auth).send({ note: 'checked website' }).expect(400);
    const before = sent.length;
    await request(http).post(`/admin/consultants/${id}/verify`).set(auth).send({ note: 'website and LinkedIn checked' }).expect(200);
    expect((await db.query(`SELECT status FROM consultant_accounts WHERE id=$1`, [id])).rows[0].status).toBe('verified');
    expect((await db.query(`SELECT status FROM owner_actions WHERE dedupe_key=$1`, [`consultant-verify-${id}`])).rows[0].status).toBe('done');
    expect(sent.length).toBe(before + 1);
    await request(http).post(`/admin/consultants/${id}/reject`).set(auth).send({}).expect(200);
    const c = (await db.query(`SELECT code FROM consultant_accounts WHERE id=$1`, [id])).rows[0];
    const r = await request(http).post('/rfq').send({ email: 'x@y.test', product: 'kraft paper', quantity: 10, maxUnitPrice: 5, currency: 'USD', country: 'US', ref: c.code }).expect(201);
    expect((await db.query(`SELECT consultant_id FROM shopping_requests WHERE id=$1`, [r.body.id])).rows[0].consultant_id).toBeNull();
    // Owner 24 Dec: pause, resume (no email), remove for good (final; their requests stay).
    await request(http).post(`/admin/consultants/${id}/resume`).set(auth).send({}).expect(400);
    await request(http).post(`/admin/consultants/${id}/verify`).set(auth).send({ note: 'checked again' }).expect(200);
    await request(http).post(`/admin/consultants/${id}/suspend`).set(auth).send({ note: 'pause' }).expect(200);
    const mails = sent.length;
    await request(http).post(`/admin/consultants/${id}/resume`).set(auth).send({}).expect(200);
    expect(sent.length).toBe(mails);
    expect((await db.query(`SELECT status, status_note FROM consultant_accounts WHERE id=$1`, [id])).rows[0]).toEqual({ status: 'verified', status_note: 'pause' });
    await request(http).post(`/admin/consultants/${id}/remove`).set(auth).send({ note: 'no' }).expect(400);
    await request(http).post(`/admin/consultants/${id}/remove`).set(auth).send({ note: 'not a real agency' }).expect(200);
    await request(http).post(`/admin/consultants/${id}/verify`).set(auth).send({ note: 'checked again' }).expect(400);
    const rfqs = (await db.query(`SELECT count(*)::int n FROM shopping_requests WHERE consultant_id=$1`, [id])).rows[0].n;
    expect(rfqs).toBe(1);
  });
});
