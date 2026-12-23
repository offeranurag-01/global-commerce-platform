import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';

// Free public business pages (owner 23 Dec 2026: "Invite business to get registered with us and having a page for their business").
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';
// Supplier terms version depends on the date (per-RFQ fee from 18 Dec 2026, new rates from 1 Jan 2027): pin the first version for the older flows.
process.env.SUPPLIER_TERMS_TODAY = '2026-12-17';

const { migrate, seed, setMailTransportForTests, outreachStopToken } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
const { totp, hashPassword } = await import('../dist/security.js');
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
  process.env.OWNER_REPORT_EMAIL = 'owner@example.test'; process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
});
afterAll(async () => { delete process.env.SMTP_USER; delete process.env.SMTP_PASSWORD; await app?.close(); await db?.end(); });


describe('business pages (owner 23 Dec)', () => {
  it('a page appears only for a verified business that opted in, with public facts only; the owner is emailed to verify at once', async () => {
    const a = await account('sales@okra.test');
    const reg = await request(http).post('/supplier/register').set(a).send({ company: 'Okra & Spice Exports Pvt Ltd', contactName: 'Ravi Secret', phone: '+91 99999 11111', country: 'IN',
      kind: 'manufacturer', categories: ['fresh okra', 'green chilli'], buys: ['packaging'], shipsTo: ['AE', 'GB'], description: 'Fresh vegetable exporter.', publicPage: true, acceptTerms: true }).expect(201);
    const alert = sent.find((m) => m.to === 'owner@example.test' && /New business to verify: Okra & Spice/.test(m.subject));
    expect(alert?.text).toMatch(/Public page: yes, after you verify/);
    const me = (await request(http).get('/supplier/me').set(a).expect(200)).body.supplier;
    expect(me.page_slug).toMatch(/^okra-spice-exports-pvt-ltd-[0-9a-f]{6}$/);
    expect(me.public_page).toBe(true);
    await request(http).get(`/companies/${me.page_slug}`).expect(404); // not verified yet
    expect((await request(http).get('/companies').expect(200)).body.companies).toEqual([]);
    await db.query(`UPDATE supplier_accounts SET status='verified', decided_at=now() WHERE id=$1`, [reg.body.id]);
    const page = (await request(http).get(`/companies/${me.page_slug}`).expect(200)).body;
    expect(page).toMatchObject({ company: 'Okra & Spice Exports Pvt Ltd', country_code: 'IN', categories: ['fresh okra', 'green chilli'], buys: ['packaging'] });
    const json = JSON.stringify(page);
    expect(json).not.toMatch(/Ravi|99999|sales@okra|"id"/);
    expect((await request(http).get('/companies?q=okra').expect(200)).body.companies.map((c: any) => c.slug)).toEqual([me.page_slug]);
    expect((await request(http).get('/companies?country=GB').expect(200)).body.companies).toEqual([]);
    await request(http).put('/supplier/page').set(a).send({ on: false }).expect(200); // the business withdraws consent
    await request(http).get(`/companies/${me.page_slug}`).expect(404);
  });

  it('no page without consent, even when verified', async () => {
    const b = await account('info@quiet.test');
    const reg = await request(http).post('/supplier/register').set(b).send({ company: 'Quiet Traders', contactName: 'Q', country: 'KE', acceptTerms: true }).expect(201);
    await db.query(`UPDATE supplier_accounts SET status='verified' WHERE id=$1`, [reg.body.id]);
    const slug = (await db.query(`SELECT page_slug FROM supplier_accounts WHERE id=$1`, [reg.body.id])).rows[0].page_slug;
    await request(http).get(`/companies/${slug}`).expect(404);
  });
});
