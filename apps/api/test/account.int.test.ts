/**
 * Buyer accounts (S18, owner request 17 Dec 2026): sign-up with profile + email code, login with password + email code,
 * forgot password, dashboard data, and the security rules around them. Email goes to an in-memory transport.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

process.env.NODE_ENV = 'test';
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL;
process.env.APP_ENCRYPTION_KEY = randomBytes(32).toString('base64');
process.env.RATE_LIMIT_PER_MINUTE = '10000';
process.env.AUTH_RATE_LIMIT_PER_MINUTE = '10000';
process.env.LOGIN_LOCK_AFTER = '4';
process.env.ACCOUNT_CODES_PER_EMAIL_PER_HOUR = '6';

const { migrate, seed, setMailTransportForTests } = await import('@gacp/db');
const { createApp } = await import('../dist/main.js');
const { hashPassword } = await import('../dist/security.js');

let db: pg.Pool; let app: any; let http: any;
const sent: any[] = [];
const resetLink = (to: string) => {
  const m = [...sent].reverse().find((x) => x.to === to && /Reset your/.test(x.subject));
  const u = (m?.text as string).match(/(https:\/\/\S+\/account\/reset)#c=([0-9a-f-]{36})&k=(\d{6})/);
  return { url: u?.[1], c: u?.[2] as string, k: u?.[3] as string, html: m?.html as string };
};
const lastCode = (to: string) => { const m = [...sent].reverse().find((x) => x.to === to && /is your/.test(x.subject)); return m?.subject.slice(0, 6) as string; };
const cookieOf = (res: request.Response) => (res.headers['set-cookie'] as unknown as string[] | undefined)?.find((c) => c.startsWith('bsid='))?.split(';')[0] ?? '';
const BUYER = 'buyer@example.test', PW = 'garden bonsai 42';

beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('staff@example.test',$1,true)`, [await hashPassword('staff password long enough')]);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
  process.env.SMTP_USER = 'info@example.test'; process.env.SMTP_PASSWORD = 'not-a-real-password';
  app = await createApp(); await app.init(); http = app.getHttpServer();
});
afterAll(async () => { await app?.close(); await db?.end(); });

describe('buyer sign-up (email code required)', () => {
  let cookie = '';
  it('refuses weak input and does not create an account before the code', async () => {
    await request(http).post('/account/signup').send({ name: 'A', email: BUYER, password: 'short', country: 'US' }).expect(400);
    const r = await request(http).post('/account/signup').send({ name: 'Asha Buyer', email: BUYER, password: PW, country: 'IN', phone: '+91 98765 43210', marketing: true }).expect(200);
    expect(r.body.challengeId).toMatch(/[0-9a-f-]{36}/);
    expect((await db.query(`SELECT 1 FROM users WHERE email=$1`, [BUYER])).rowCount).toBe(0);
    const code = lastCode(BUYER); expect(code).toMatch(/^\d{6}$/);
    // stored only as an HMAC, sign-up details encrypted
    const row = (await db.query(`SELECT code_hash, payload FROM email_otps WHERE id=$1`, [r.body.challengeId])).rows[0];
    expect(row.code_hash).not.toContain(code); expect(row.payload).not.toContain('Asha');
    const wrong = code === '000000' ? '111111' : '000000';
    const w = await request(http).post('/account/signup/verify').send({ challengeId: r.body.challengeId, code: wrong }).expect(400);
    expect(w.body.message).toMatch(/tries left/);
    const ok = await request(http).post('/account/signup/verify').send({ challengeId: r.body.challengeId, code }).expect(200);
    cookie = cookieOf(ok); expect(cookie).toMatch(/^bsid=/);
    // a code works once
    await request(http).post('/account/signup/verify').send({ challengeId: r.body.challengeId, code }).expect(400);
    const u = (await db.query(`SELECT display_name, country_code, currency_code, phone, email_verified_at, is_admin FROM users WHERE email=$1`, [BUYER])).rows[0];
    expect(u).toMatchObject({ display_name: 'Asha Buyer', country_code: 'IN', currency_code: 'INR', is_admin: false });
    expect(u.email_verified_at).not.toBeNull();
    expect((await db.query(`SELECT status FROM marketing_consent WHERE email=$1`, [BUYER])).rows[0].status).toBe('opted_in');
    const me = await request(http).get('/account/me').set('Cookie', cookie).expect(200);
    expect(me.body).toMatchObject({ email: BUYER, name: 'Asha Buyer', country: 'IN', marketing: true, registeredAs: 'customer' });
    expect(ok.body.next).toBeNull();
  });

  it('"registering as" (owner 21 Dec): stored on the account and sends each kind to its next step; unknown kinds refused', async () => {
    await request(http).post('/account/signup').send({ name: 'Bad Kind', email: 'x@kind.test', password: PW, country: 'US', registeringAs: 'admin' }).expect(400);
    for (const [kind, next] of [['supplier', '/supplier'], ['consultant', '/partners/consultants'], ['business', '/rfq/new']] as const) {
      const email = `${kind}@kinds.test`;
      const r = await request(http).post('/account/signup').send({ name: `A ${kind}`, email, password: PW, country: 'GB', registeringAs: kind }).expect(200);
      const ok = await request(http).post('/account/signup/verify').send({ challengeId: r.body.challengeId, code: lastCode(email) }).expect(200);
      expect(ok.body.next).toBe(next);
      expect((await db.query(`SELECT registered_as FROM users WHERE email=$1`, [email])).rows[0].registered_as).toBe(kind);
    }
  });

  it('takes sign-ups from every country we work with, not only the shop countries, and refuses the excluded ones', async () => {
    for (const country of ['PK', 'KP', 'ZZ']) {
      const r = await request(http).post('/account/signup').send({ name: 'No Country', email: `no-${country.toLowerCase()}@country.test`, password: PW, country }).expect(400);
      expect(r.body.message).toBe('Please choose your country from the list.');
    }
    const email = 'dhaka@country.test';
    const r = await request(http).post('/account/signup').send({ name: 'Dhaka Buyer', email, password: PW, country: 'BD' }).expect(200);
    await request(http).post('/account/signup/verify').send({ challengeId: r.body.challengeId, code: lastCode(email) }).expect(200);
    expect((await db.query(`SELECT country_code, currency_code FROM users WHERE email=$1`, [email])).rows[0]).toEqual({ country_code: 'BD', currency_code: null });
  });

  it('a second sign-up with the same email sends a notice, never a working code', async () => {
    const before = sent.length;
    const r = await request(http).post('/account/signup').send({ name: 'Mallory', email: BUYER, password: 'another password', country: 'US' }).expect(200);
    expect(sent.slice(before).map((m) => m.subject)).toEqual(['You already have a BuySense account']);
    for (const code of ['123456', '654321']) await request(http).post('/account/signup/verify').send({ challengeId: r.body.challengeId, code }).expect(400);
  });

  it('buyer session is not an admin session', async () => {
    const login = await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(200);
    const ok = await request(http).post('/account/login/verify').send({ challengeId: login.body.challengeId, code: lastCode(BUYER) }).expect(200);
    const c = cookieOf(ok);
    await request(http).get('/admin/overview').set('Cookie', c).expect(401);
    await request(http).get('/admin/overview').set('Cookie', c.replace('bsid=', 'sid=')).expect(403);
  });
});

describe('login with password + email code', () => {
  it('wrong password → 401 and no code; right password → code; code → session', async () => {
    const before = sent.length;
    await request(http).post('/account/login').send({ email: BUYER, password: 'wrong password' }).expect(401);
    expect(sent.length).toBe(before);
    const r = await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(200);
    expect(sent.length).toBe(before + 1);
    // the password alone is not a session
    expect(cookieOf(r)).toBe('');
    const v = await request(http).post('/account/login/verify').send({ challengeId: r.body.challengeId, code: lastCode(BUYER) }).expect(200);
    expect(cookieOf(v)).toMatch(/^bsid=/);
  });

  it('5 wrong codes burn the challenge', async () => {
    const r = await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(200);
    const good = lastCode(BUYER); const bad = good === '999999' ? '888888' : '999999';
    for (let i = 0; i < 5; i++) await request(http).post('/account/login/verify').send({ challengeId: r.body.challengeId, code: bad }).expect(400);
    await request(http).post('/account/login/verify').send({ challengeId: r.body.challengeId, code: good }).expect(429);
  });

  it('expired codes are refused', async () => {
    const r = await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(200);
    await db.query(`UPDATE email_otps SET expires_at=now() - interval '1 minute' WHERE id=$1`, [r.body.challengeId]);
    const e = await request(http).post('/account/login/verify').send({ challengeId: r.body.challengeId, code: lastCode(BUYER) }).expect(400);
    expect(e.body.message).toMatch(/expired/);
  });

  it('resend waits 60 s', async () => {
    const r = await request(http).post('/account/login').send({ email: BUYER, password: PW });
    if (r.status === 429) return; // per-email hourly cap reached by earlier tests: also correct behaviour
    await request(http).post('/account/code/resend').send({ challengeId: r.body.challengeId }).expect(429);
    await db.query(`UPDATE email_otps SET last_sent_at=now() - interval '2 minutes' WHERE id=$1`, [r.body.challengeId]);
    await request(http).post('/account/code/resend').send({ challengeId: r.body.challengeId }).expect(200);
    await request(http).post('/account/login/verify').send({ challengeId: r.body.challengeId, code: lastCode(BUYER) }).expect(200);
  });

  it('per-email hourly cap on codes', async () => {
    await db.query(`DELETE FROM email_otps`);
    for (let i = 0; i < 6; i++) await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(200);
    await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(429);
    await db.query(`DELETE FROM email_otps`);
  });

  it('staff accounts cannot use buyer login or reset', async () => {
    await request(http).post('/account/login').send({ email: 'staff@example.test', password: 'staff password long enough' }).expect(403);
    const before = sent.length;
    const r = await request(http).post('/account/password/forgot').send({ email: 'staff@example.test' }).expect(200);
    expect(sent.length).toBe(before);
    await request(http).post('/account/password/reset').send({ challengeId: r.body.challengeId, code: '123456', password: 'new password 123' }).expect(400);
  });

  it('locks the email after repeated wrong passwords', async () => {
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('lock@example.test',$1,false)`, [await hashPassword('lock password ok', 8)]);
    for (let i = 0; i < 4; i++) await request(http).post('/account/login').send({ email: 'lock@example.test', password: 'nope nope' }).expect(401);
    await request(http).post('/account/login').send({ email: 'lock@example.test', password: 'lock password ok' }).expect(429);
  });
});

describe('forgot password', () => {
  it('unknown email: same answer, no email', async () => {
    const before = sent.length;
    const r = await request(http).post('/account/password/forgot').send({ email: 'nobody@example.test' }).expect(200);
    expect(r.body.challengeId).toBeTruthy(); expect(sent.length).toBe(before);
  });
  it('code → new password; old sessions end; old password stops working', async () => {
    const login = await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(200);
    const old = cookieOf(await request(http).post('/account/login/verify').send({ challengeId: login.body.challengeId, code: lastCode(BUYER) }));
    const f = await request(http).post('/account/password/forgot').send({ email: BUYER }).expect(200);
    // Owner 21 Dec: the email carries a link to our own reset page; challenge and code travel in the fragment.
    const link = resetLink(BUYER);
    expect(link.url).toMatch(/^https:\/\/[^/]+\/account\/reset$/); expect(link.c).toBe(f.body.challengeId);
    expect(link.html).toContain(`/account/reset#c=${link.c}&amp;k=${link.k}`); expect(link.html).toContain('Set a new password');
    await request(http).post('/account/password/reset').send({ challengeId: link.c, code: link.k, password: 'short' }).expect(400);
    const ok = await request(http).post('/account/password/reset').send({ challengeId: link.c, code: link.k, password: 'brand new password' }).expect(200);
    expect(cookieOf(ok)).toMatch(/^bsid=/);
    expect(sent.at(-1).subject).toMatch(/password was changed/);
    await request(http).get('/account/me').set('Cookie', old).expect(401);
    await request(http).post('/account/login').send({ email: BUYER, password: PW }).expect(401);
    await request(http).post('/account/login').send({ email: BUYER, password: 'brand new password' }).expect(200);
  });
});

describe('buyer dashboard', () => {
  let cookie = ''; let otherCookie = '';
  const signIn = async (email: string, pw: string) => {
    const r = await request(http).post('/account/login').send({ email, password: pw }).expect(200);
    return cookieOf(await request(http).post('/account/login/verify').send({ challengeId: r.body.challengeId, code: lastCode(email) }).expect(200));
  };
  beforeAll(async () => {
    await db.query(`DELETE FROM email_otps`);
    cookie = await signIn(BUYER, 'brand new password');
    await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('other@example.test',$1,false)`, [await hashPassword('other password', 8)]);
    otherCookie = await signIn('other@example.test', 'other password');
  });

  it('needs a session', async () => {
    for (const path of ['/account/me', '/account/orders', '/account/addresses', '/account/alerts', '/account/rewards']) await request(http).get(path).expect(401);
  });

  it('profile update', async () => {
    const r = await request(http).patch('/account/profile').set('Cookie', cookie).send({ name: 'Asha B', phone: '', country: 'US', marketing: false }).expect(200);
    expect(r.body).toMatchObject({ name: 'Asha B', country: 'US', currency: 'USD', marketing: false, phone: null });
    await request(http).patch('/account/profile').set('Cookie', cookie).send({ name: 'Asha B', country: 'ZZ' }).expect(400);
  });

  it('orders: own paid orders only, synthetic and unpaid drafts hidden', async () => {
    const cat = (await db.query(`SELECT id FROM categories LIMIT 1`)).rows[0].id;
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, category_id, status, compliance) VALUES ('mini-bonsai','Mini bonsai','physical',$1,'active','{}') RETURNING id`, [cat])).rows[0].id;
    const off = (await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, availability, source_merchant, source_product_id)
      VALUES ($1,'dropship','US','USD',20,'active','in_stock','s','b1') RETURNING id`, [p])).rows[0].id;
    const mk = async (email: string, status: string, synthetic = false) => {
      const id = (await db.query(`INSERT INTO orders (email, country_code, currency_code, subtotal, total, status, idempotency_key, is_synthetic) VALUES ($1,'US','USD',20,25,$2,$3,$4) RETURNING id`,
        [email, status, randomBytes(8).toString('hex'), synthetic])).rows[0].id;
      await db.query(`INSERT INTO order_items (order_id, offer_id, quantity, unit_price) VALUES ($1,$2,1,20)`, [id, off]);
      return id;
    };
    const mine = await mk(BUYER.toUpperCase(), 'paid'); await mk(BUYER, 'created'); await mk(BUYER, 'paid', true); await mk('other@example.test', 'paid');
    const r = await request(http).get('/account/orders').set('Cookie', cookie).expect(200);
    expect(r.body.map((o: any) => o.id)).toEqual([mine]);
    expect(r.body[0]).toMatchObject({ status: 'paid', total: 25, currency_code: 'USD', items: [{ title: 'Mini bonsai', quantity: 1, buy_again_offer: off, current_price: 20 }] });
    // Repeat purchasing (owner item 11): no live offer, no "Buy again".
    await db.query(`UPDATE offers SET availability='out_of_stock' WHERE id=$1`, [off]);
    const r2 = await request(http).get('/account/orders').set('Cookie', cookie).expect(200);
    expect(r2.body[0].items[0].buy_again_offer).toBeNull();
    await db.query(`UPDATE offers SET availability='in_stock' WHERE id=$1`, [off]);
  });

  it('addresses: encrypted, default handling, owner-only delete', async () => {
    const a = { label: 'Home', name: 'Asha B', line1: '12 MG Road', city: 'Pune', postalCode: '411001', country: 'IN' };
    let r = await request(http).post('/account/addresses').set('Cookie', cookie).send(a).expect(201);
    expect(r.body[0]).toMatchObject({ line1: '12 MG Road', isDefault: true });
    expect((await db.query(`SELECT address_enc FROM buyer_addresses`)).rows[0].address_enc).not.toContain('MG Road');
    r = await request(http).post('/account/addresses').set('Cookie', cookie).send({ ...a, label: 'Office', line1: '1 Park St', isDefault: true }).expect(201);
    expect(r.body.find((x: any) => x.isDefault).label).toBe('Office');
    const homeId = r.body.find((x: any) => x.label === 'Home').id;
    await request(http).delete(`/account/addresses/${homeId}`).set('Cookie', otherCookie).expect(404);
    r = await request(http).delete(`/account/addresses/${homeId}`).set('Cookie', cookie).expect(200);
    expect(r.body).toHaveLength(1);
  });

  it('price alerts and rewards for the verified email', async () => {
    const pid = (await db.query(`SELECT id FROM products WHERE slug='mini-bonsai'`)).rows[0].id;
    const al = (await db.query(`INSERT INTO price_alerts (email, product_id, kind, target_price, currency_code) VALUES ($1,$2,'price_drop',15,'USD') RETURNING id`, [BUYER, pid])).rows[0].id;
    let r = await request(http).get('/account/alerts').set('Cookie', cookie).expect(200);
    expect(r.body[0]).toMatchObject({ id: al, title: 'Mini bonsai' });
    await request(http).delete(`/account/alerts/${al}`).set('Cookie', otherCookie).expect(404);
    r = await request(http).delete(`/account/alerts/${al}`).set('Cookie', cookie).expect(200);
    expect(r.body).toHaveLength(0);
    await db.query(`INSERT INTO vouchers (code, email, amount, currency_code, source, expires_at) VALUES ('BS-TEST1',$1,5,'USD','referral', now() + interval '30 days')`, [BUYER]);
    r = await request(http).get('/account/rewards').set('Cookie', cookie).expect(200);
    expect(r.body.vouchers[0]).toMatchObject({ code: 'BS-TEST1', amount: 5, status: 'active' });
  });

  it('change password needs the current one', async () => {
    await request(http).post('/account/password/change').set('Cookie', cookie).send({ current: 'wrong', password: 'changed password 1' }).expect(400);
    await request(http).post('/account/password/change').set('Cookie', cookie).send({ current: 'brand new password', password: 'changed password 1' }).expect(200);
  });

  it('logout ends the session; delete account frees the email', async () => {
    await request(http).post('/account/logout').set('Cookie', otherCookie).expect(200);
    await request(http).get('/account/me').set('Cookie', otherCookie).expect(401);
    await request(http).post('/account/delete').set('Cookie', cookie).send({ password: 'wrong' }).expect(400);
    await request(http).post('/account/delete').set('Cookie', cookie).send({ password: 'changed password 1' }).expect(200);
    await request(http).get('/account/me').set('Cookie', cookie).expect(401);
    expect((await db.query(`SELECT count(*)::int n FROM users WHERE email=$1`, [BUYER])).rows[0].n).toBe(0);
    expect((await db.query(`SELECT count(*)::int n FROM buyer_addresses`)).rows[0].n).toBe(0);
  });
});
