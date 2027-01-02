import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes, createHash } from 'node:crypto';

// Requests shown with the buyer's consent, and supplier offers (owner 31 Dec 2026): checked by us first, no names or contacts in public.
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
const now = (sql: string, p: unknown[] = []) => db.query(sql, p);
let buyer: any; let seller: any; let owner: any; let rfq: string;
beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await now('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  [buyer, seller, owner] = [await account('buyer@hidden.test'), await account('seller@hidden.test'), await account('owner@site.test', true)];
  rfq = (await now(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, company, details, active, confirmed_at)
    VALUES ('buyer@hidden.test','PVC pipes for Hidden Farms','pvc pipes',9.5,'USD','KE','c','s','business',4000,'Hidden Farms','call me',true,now()) RETURNING id`)).rows[0].id;
  await now(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, categories, status) VALUES ($1,'Hidden Pipes Ltd','IN','B','{PVC pipes}','verified')`, [seller.id]);
});
afterAll(async () => { await app?.close(); await db?.end(); });
const waiting = async (table: string) => (await request(http).get('/admin/listings').set(owner.h).expect(200)).body.find((x: any) => x.table === table);
const show = (x: any, code = 200, d = 'show') => request(http).post(`/admin/listings/${x.table}/${x.id}/${d}`).set(owner.h).send({ seen: x.seen }).expect(code);

it('a buyer request shows only with the buyer\'s yes and our check, without name, contact, price or private details', async () => {
  const url = `/account/rfqs/${rfq}/share`; const text = { on: true, consent: true, title: '4,000 PVC pipes, 110 mm', details: 'Pressure class 10.' };
  await request(http).put(url).send(text).expect(401);
  await request(http).put(url).set(seller.h).send(text).expect(404); // someone else's request
  await request(http).put(url).set(buyer.h).send({ ...text, consent: false }).expect(400);
  expect((await request(http).put(url).set(buyer.h).send({ ...text, details: 'For Hidden Farms' }).expect(400)).body.message).toMatch(/company name/);
  await request(http).put(url).set(buyer.h).send(text).expect(200);
  expect((await request(http).get('/requirements').expect(200)).body.total).toBe(0);
  const w = await waiting('request');
  await request(http).put(url).set(buyer.h).send({ ...text, title: '4,000 PVC pipes, 110 mm, blue' }).expect(200);
  await show(w, 404); // the text changed after we looked
  await show(await waiting('request'));
  const r = (await request(http).get('/requirements?kind=request').expect(200)).body;
  expect(r.items).toHaveLength(1);
  expect(r.items[0]).toMatchObject({ kind: 'request', title: '4,000 PVC pipes, 110 mm, blue', quantity: 4000, country: 'KE', source: null });
  expect(JSON.stringify(r)).not.toMatch(/hidden|call me|9\.5|"c"|"s"/i);
  expect((await request(http).get('/requirements?kind=tender').expect(200)).body.matching).toBe(0);
  const mine = (await request(http).get('/supplier/requirements').set(seller.h).expect(200)).body;
  expect(mine.items.map((x: any) => x.kind)).toEqual(['request']);
  await request(http).get(`/supplier/requirements/${r.items[0].id}`).set(seller.h).expect(404); // no notice, so nothing about the buyer
  await now(`UPDATE shopping_requests SET active=false WHERE id=$1`, [rfq]);
  await request(http).get(`/requirements/${r.items[0].id}`).expect(404); // stopped by the buyer: gone at once
  await now(`UPDATE shopping_requests SET active=true WHERE id=$1`, [rfq]);
  await request(http).put(url).set(buyer.h).send({ on: false }).expect(200);
  await request(http).get(`/requirements/${r.items[0].id}`).expect(404);
});

it('a verified supplier\'s offer shows after our check, without the supplier\'s name', async () => {
  const o = { kind: 'surplus', title: 'PVC pipe, 90 mm, end of line', details: 'New stock in original packing, stored indoors.', quantity: '2,500 m' };
  await request(http).post('/supplier/offers').set(seller.h).send(o).expect(403); // terms first
  await now(`UPDATE supplier_accounts SET terms_version='2026-12-21', terms_accepted_at=now()`);
  await request(http).post('/supplier/offers').set(seller.h).send({ ...o, details: 'Mail sales@hidden.test for the full list.' }).expect(400);
  await request(http).post('/supplier/offers').set(seller.h).send({ ...o, kind: 'anything' }).expect(400);
  await request(http).post('/supplier/offers').set(seller.h).send({ ...o, details: 'New stock in original packing, USD 2 per metre.' }).expect(400);
  const { id } = (await request(http).post('/supplier/offers').set(seller.h).send(o).expect(201)).body;
  await request(http).get(`/offers/${id}`).expect(404);
  await show(await waiting('offer'));
  const r = (await request(http).get('/offers').expect(200)).body;
  expect(r.offers).toHaveLength(1); expect(r.offers[0]).toMatchObject({ kind: 'surplus', country: 'IN', quantity: '2,500 m' });
  expect(JSON.stringify(r)).not.toMatch(/hidden/i);
  expect((await request(http).get('/offers?kind=distributor').expect(200)).body.offers).toEqual([]);
  await now(`UPDATE supplier_accounts SET status='suspended'`); await request(http).get(`/offers/${id}`).expect(404);
  await now(`UPDATE supplier_accounts SET status='verified'`);
  await request(http).post(`/supplier/offers/${id}/remove`).set(seller.h).expect(200);
  await request(http).get(`/offers/${id}`).expect(404);
  await request(http).get('/admin/listings').set(seller.h).expect(401);
});

it('tender emails start only with the supplier\'s own tick', async () => {
  const read = async () => (await now(`SELECT tender_alerts a, last_tender_alert_at t FROM supplier_accounts`)).rows[0];
  expect((await read()).a).toBe(false);
  await request(http).put('/supplier/tender-alerts').send({ on: true }).expect(401);
  await request(http).put('/supplier/tender-alerts').set(seller.h).send({ on: true }).expect(200);
  expect((await read()).a).toBe(true); expect((await read()).t).toBeTruthy();
  await request(http).put('/supplier/tender-alerts').set(seller.h).send({ on: false }).expect(200);
  expect((await read()).a).toBe(false);
});

it('a partner sees only own results, without the client\'s text', async () => {
  await request(http).get('/consultants/mine').expect(401);
  expect((await request(http).get('/consultants/mine').set(buyer.h).expect(200)).body).toEqual({ partner: null });
  const partner = await account('partner@agent.test');
  const c = (await now(`INSERT INTO consultant_accounts (code, name, email, terms_version) VALUES ('ABCD2345','Pat','partner@agent.test','x') RETURNING id`)).rows[0].id;
  await now(`UPDATE shopping_requests SET consultant_id=$1`, [c]);
  const r = (await request(http).get('/consultants/mine').set(partner.h).expect(200)).body;
  expect(r).toMatchObject({ partner: { code: 'ABCD2345' }, written: 0, requests: [{ country: 'KE', quotes: 0, stage: 'searching suppliers' }] });
  // A supplier's quote counts only once the owner has approved our price (S12.7): until then a partner must not tell the client about it.
  await now(`INSERT INTO rfq_quotes (request_id, supplier_id, unit_price, quantity, currency_code, lead_days, valid_until) SELECT r.id, s.id, 20, 200, 'USD', 10, current_date + 10 FROM shopping_requests r, supplier_accounts s WHERE r.consultant_id=$1 LIMIT 1`, [c]);
  const seen = async () => (await request(http).get('/consultants/mine').set(partner.h).expect(200)).body.requests[0];
  expect(await seen()).toMatchObject({ quotes: 0, stage: 'searching suppliers' });
  await now(`UPDATE rfq_quotes SET our_unit_price=22, our_approved_at=now()`);
  expect(await seen()).toMatchObject({ quotes: 1, stage: 'quotes received' });
  expect(r.link).toMatch(/\/rfq\/new\?ref=ABCD2345$/); expect(JSON.stringify(r)).not.toMatch(/pipes|hidden/i);
});
