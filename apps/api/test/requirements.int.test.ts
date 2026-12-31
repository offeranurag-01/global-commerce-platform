import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';

// Public page of open requirements (owner 31 Dec 2026, attraction mission): no buyer details in public, notice link for registered businesses.
process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';

const { migrate, seed } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
let db: pg.Pool; let app: any; let http: any;

async function account(email: string, admin = false) {
  const id = (await db.query(`INSERT INTO users (email, password_hash, is_admin, mfa_enabled, email_verified_at) VALUES ($1,'x',$2,$2,now()) RETURNING id`, [email, admin])).rows[0].id;
  const token = randomBytes(24).toString('base64url');
  await db.query(`INSERT INTO sessions (user_id, token_hash, kind, mfa_verified, expires_at) VALUES ($1,$2,$3,true, now() + interval '1 day')`,
    [id, createHash('sha256').update(token).digest('hex'), admin ? 'admin' : 'buyer']);
  return { id, h: admin ? { Authorization: `Bearer ${token}` } : { Cookie: `bsid=${token}` } };
}
async function tender(o: Record<string, unknown>) {
  const t = { source: 'contracts_finder_tender', country: 'GB', buyer: 'Northtown Council', title: 'Item', category: 'goods', trade: null, days: 10, status: 'new', ...o };
  return (await db.query(`INSERT INTO open_tenders (source, external_id, country_code, buyer_name, title, category, trade, closes_at, published_on, notice_url, contact_email, status)
    VALUES ($1, gen_random_uuid()::text, $2,$3,$4,$5,$6, now() + make_interval(days => $7::int), current_date, 'https://notice.test/1', 'buyer@northtown.test', $8) RETURNING id`,
    [t.source, t.country, t.buyer, t.title, t.category, t.trade, t.days, t.status])).rows[0].id as string;
}
let lights: string; let chairs: string;
beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  lights = await tender({ title: 'Northtown Council - supply of LED street lights', trade: 'Lighting equipment' });
  chairs = await tender({ title: 'Office chairs', country: 'KE', source: 'ocp_64', status: 'skipped' });
  await tender({ title: 'Closed pumps', days: 0 });
  await tender({ title: 'Pumps from an unknown source', source: 'somewhere' });
  await tender({ title: 'Pumps for Lahore', country: 'PK' });
  await tender({ title: 'Supply of explosives and ammunition' });
});
afterAll(async () => { await app?.close(); await db?.end(); });

describe('open requirements', () => {
  it('lists only notices we may show, without the buyer, the contact or the link', async () => {
    const r = (await request(http).get('/requirements').expect(200)).body;
    expect(r.items.map((x: any) => x.title).sort()).toEqual(['Office chairs', 'supply of LED street lights']);
    expect(r.total).toBe(2);
    const one = (await request(http).get(`/requirements/${lights}`).expect(200)).body;
    expect(one).toMatchObject({ kind: 'tender', country: 'GB', source: { name: 'UK Contracts Finder' } });
    expect(JSON.stringify([r, one])).not.toMatch(/northtown|notice\.test|buyer/i);
    expect((await request(http).get('/requirements?country=ke').expect(200)).body.items.map((x: any) => x.id)).toEqual([chairs]);
    expect((await request(http).get('/requirements?q=led%20lights').expect(200)).body.matching).toBe(1);
    await request(http).get('/requirements/not-an-id').expect(404);
  });

  it('a registered business sees what fits it and can open the official notice; others cannot', async () => {
    await request(http).get(`/supplier/requirements/${lights}`).expect(401);
    const a = await account('sales@bulbs.test');
    await request(http).get('/supplier/requirements').set(a.h).expect(403);
    await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name) VALUES ($1,'Bulbs Ltd','IN','B')`, [a.id]);
    expect((await request(http).get('/supplier/requirements').set(a.h).expect(200)).body.needsCategories).toBe(true);
    await db.query(`UPDATE supplier_accounts SET categories='{LED lights}' WHERE user_id=$1`, [a.id]);
    const mine = (await request(http).get('/supplier/requirements').set(a.h).expect(200)).body;
    expect(mine.items.map((x: any) => [x.id, x.because])).toEqual([[lights, ['led', 'light']]]);
    expect((await request(http).get(`/supplier/requirements/${lights}`).set(a.h).expect(200)).body).toEqual({ buyer: 'Northtown Council', noticeUrl: 'https://notice.test/1' });
    await db.query(`UPDATE supplier_accounts SET status='suspended' WHERE user_id=$1`, [a.id]);
    await request(http).get(`/supplier/requirements/${lights}`).set(a.h).expect(403);
  });

  it('the owner can hide a notice and put it back; nobody else can', async () => {
    await request(http).post(`/admin/requirements/${chairs}/hide`).send({ hidden: true }).expect(401);
    const o = await account('owner@site.test', true);
    await request(http).post(`/admin/requirements/${chairs}/hide`).set(o.h).send({ hidden: true }).expect(200);
    await request(http).get(`/requirements/${chairs}`).expect(404);
    expect((await request(http).get('/requirements').expect(200)).body.total).toBe(1);
    await request(http).post(`/admin/requirements/${chairs}/hide`).set(o.h).send({ hidden: false }).expect(200);
    await request(http).get(`/requirements/${chairs}`).expect(200);
  });
});
