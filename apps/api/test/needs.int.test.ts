/** Site needs and our own supplier book (owner 28 Dec 2026: "First put all agents at website"). Synthetic test rows only. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

let db: pg.Pool; let app: any; let http: any; let dbm: any;
const auth: Record<string, string> = {};

beforeAll(async () => {
  Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000', AUTH_RATE_LIMIT_PER_MINUTE: '10000' });
  dbm = await import('@gacp/db');
  const { createApp } = await import('../dist/main.js'); const { totp, hashPassword } = await import('../dist/security.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await dbm.migrate(db); await dbm.seed(db);
  app = await createApp(); await app.init(); http = app.getHttpServer();
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner@example.test',$1,true)`, [await hashPassword('owner password long enough')]);
  const login = await request(http).post('/auth/login').send({ email: 'owner@example.test', password: 'owner password long enough' });
  auth.Authorization = `Bearer ${login.body.token}`;
  const e = await request(http).post('/auth/mfa/enrol').set(auth);
  await request(http).post('/auth/mfa/verify').set(auth).send({ code: totp(e.body.secret) }).expect(200);
});
afterAll(async () => { await app?.close(); await db?.end(); });

// Same headers as the threads' files; contact columns are present and must not be stored.
const LIST = '\uFEFFNo.,Group,Buyer,Country,Item asked for,Spec known so far,Quantity,Delivery place,Date,Contact,Requirement state,Owner thread,Record\n'
  + '1,1 Talk,TEST Valve Buyer,India,Ball valves,"2 inch, SS316 body",400 nos,Mombasa,15 Jan,test@example.test,"Asked, waiting",MACHINERY,TST0001\n'
  + '2,2 Tenders,TEST School,Kenya,School uniforms,Unknown,Unknown,Nairobi,Unknown,,Not asked yet,CLOTHING,TST0002\n'
  + '3,2 Tenders,TEST Old,UK,HDPE pipes,PE100,2 km,Leeds,1 Dec,,Closed,BUILDING,TST0003\n'
  + '4,2 Tenders,,UK,,,,,,,,,TST0004\n';
const BOOK = '#,Company,Products / grades,City,Country,Email (own site),Website / source,Status,Trade,Product group\n'
  + '1,TEST Valves Pvt,"Ball valves, gate valves, SS316",Pune,IN,sales@example.test,https://valves.example.test,found,,Ball valves\n'
  + '2,TEST Karachi Valves,Ball valves,Karachi,PK,,,found,,\n'
  + '3,TEST Pipes,HDPE pipes and fittings,Leeds,GB,,,found,,\n'
  + '4,TEST Bounced Valves,Ball valves SS316,Pune,IN,,,bounced 27 Dec,,\n'
  + '5,TEST Held Valves,Ball valves SS316,Pune,IN,,https://www.held-valves.example.test/about,found,,\n';

describe('Admin needs (28 Dec 2026)', () => {
  it('is Admin only', async () => {
    await request(http).get('/admin/needs').expect(401);
    await request(http).post('/admin/needs/import/requirements').set('Content-Type', 'text/csv').send(LIST).expect(401);
  });
  it('imports the list without contacts, marks complete and closed rows, and matches only allowed suppliers', async () => {
    const r = (await request(http).post('/admin/needs/import/requirements').set(auth).set('Content-Type', 'text/csv').send(LIST).expect(200)).body;
    expect(r).toMatchObject({ added: 3, updated: 0 }); expect(r.skipped).toEqual([{ row: 5, reason: 'no item' }]);
    const b = (await request(http).post('/admin/needs/import/suppliers').set(auth).set('Content-Type', 'text/csv').send(BOOK).expect(200)).body;
    await db.query(`INSERT INTO outreach_holds (target, reason) VALUES ('held-valves.example.test','TEST hold')`); await request(http).post('/admin/needs/rematch').set(auth).expect(200);
    expect(b).toMatchObject({ added: 5 }); expect(b.match).toMatchObject({ needs: 2, matched: 1, unmatched: 1 });
    const cols = (await db.query(`SELECT column_name FROM information_schema.columns WHERE table_name IN ('site_needs','book_suppliers')`)).rows.map((x) => x.column_name);
    expect(cols.some((c: string) => /email|phone|contact/.test(c))).toBe(false);
    const list = (await request(http).get('/admin/needs').set(auth).expect(200)).body;
    expect(list.needs.map((n: any) => n.record)).toEqual(['TST0001', 'TST0002']);
    const valve = list.needs[0];
    expect(valve).toMatchObject({ state: 'complete', country_code: 'IN', missing: [] });
    // Never the PK maker or a bounced one. DIV 29 Dec: a held domain is shown after the free match, marked taken, and not counted.
    expect(valve.suppliers.map((s: any) => [s.company, s.takenBy])).toEqual([['TEST Valves Pvt', null], ['TEST Held Valves', 'TEST hold']]);
    expect((await request(http).get('/admin/needs?matched=yes').set(auth).expect(200)).body.needs.map((n: any) => n.record)).toEqual(['TST0001']);
    expect(list.needs[1]).toMatchObject({ state: 'open', missing: ['spec', 'quantity', 'date'], suppliers: [] });
    expect(list.summary).toMatchObject({ open_or_complete: 2, complete: 1, with_supplier: 1, with_taken_supplier: 1, suppliers: 5 });
    expect((await request(http).get('/admin/needs?missing=quantity').set(auth).expect(200)).body.needs.map((n: any) => n.record)).toEqual(['TST0002']);
    expect((await request(http).get('/admin/needs?state=closed').set(auth).expect(200)).body.needs.map((n: any) => n.record)).toEqual(['TST0003']);
    // a second import updates, never duplicates
    expect((await request(http).post('/admin/needs/import/requirements').set(auth).set('Content-Type', 'text/csv').send(LIST).expect(200)).body).toMatchObject({ added: 0, updated: 3 });
  });
  it('turns open tenders into needs and closes them after their date', async () => {
    await db.query(`INSERT INTO open_tenders (source, external_id, country_code, buyer_name, title, closes_at, status) VALUES
      ('worldbank','T1','KE','TEST Ministry','Supply of HDPE pipes', now() + interval '20 days', 'skipped')`);
    const r = (await request(http).post('/admin/needs/rematch').set(auth).expect(200)).body;
    expect(r.tenders.upserted).toBe(1);
    const n = (await request(http).get('/admin/needs?country=KE').set(auth).expect(200)).body.needs;
    expect(n[0]).toMatchObject({ source: 'tender', record: 'worldbank:T1', state: 'open' });
    expect(n[0].suppliers.map((s: any) => s.company)).toEqual(['TEST Pipes']);
    await db.query(`UPDATE open_tenders SET closes_at = now() - interval '1 day' WHERE external_id='T1'; UPDATE site_needs SET closes_at = now() - interval '1 day' WHERE record='worldbank:T1'`);
    expect((await dbm.syncTenderNeeds(db)).closed).toBe(1);
  });
  it('refuses an empty upload', async () => {
    await request(http).post('/admin/needs/import/suppliers').set(auth).set('Content-Type', 'text/csv').send('nothing').expect(400);
  });
  it('private buyer pages: imports the list, queues a quality test, exports the found needs as CSV', async () => {
    await request(http).post('/admin/needs/pages/import').set('Content-Type', 'text/csv').send('URL\nhttps://a.example/buy\n').expect(401);
    const r = await request(http).post('/admin/needs/pages/import').set(auth).set('Content-Type', 'text/csv')
      .send('URL,Company,Country,Trade,Source,Thread\nhttps://a.example/procurement,TEST A,IN,building,S15,BUILDING\nftp://x.example,TEST X,IN,,,\n').expect(200);
    expect(r.body).toMatchObject({ added: 1, updated: 0 }); expect(r.body.skipped).toHaveLength(1);
    await request(http).post('/admin/needs/pages/compare').set(auth).send({ urls: ['javascript:alert(1)'] }).expect(400);
    expect((await request(http).post('/admin/needs/pages/compare').set(auth).send({ urls: ['https://a.example/procurement'] }).expect(200)).body.queued).toBe(1);
    const pages = (await request(http).get('/admin/needs/pages').set(auth).expect(200)).body;
    expect(pages.byState).toEqual([expect.objectContaining({ state: 'active', n: 1 })]);
    expect(pages.compareWaiting.urls).toEqual(['https://a.example/procurement']);
    const page = (await db.query(`SELECT id, url, company, country_code, trade, added_by FROM purchase_pages`)).rows[0];
    await dbm.savePageReading(db, page, { status: '1 needs', hash: 'h', needs: [{ item: 'TEST cement, OPC 53', spec: null, quantity: '500 t', place: null, date: null, evidence: 'We buy 500 t of "TEST cement", OPC 53.' }] });
    const csv = await request(http).get('/admin/needs/pages/new.csv').set(auth).expect(200);
    expect(csv.headers['content-type']).toMatch(/text\/csv/);
    expect(csv.text.split('\n')[0]).toBe('Company,Country,Item,Spec,Quantity,Place,Date,State,Page,Words on the page,Thread,Found (UTC)');
    expect(csv.text).toContain('TEST A,IN,"TEST cement, OPC 53",,500 t,,,open,https://a.example/procurement,"We buy 500 t of ""TEST cement"", OPC 53.",BUILDING,');
  });
});
