/** Daily purchasing opportunity newsletter (owner, 29 Dec 2026; S17.7): own list, double opt-in, one-click stop, today's issue only, never twice. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { randomBytes } from 'node:crypto';

let db: pg.Pool; let app: any; let srv: any; let token = ''; let lib: any; const sent: any[] = [];
const env = { SMTP_USER: 'info@buysense.online', SMTP_PASSWORD: 'x' };
beforeAll(async () => {
  Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000', FORM_RATE_LIMIT_PER_MINUTE: '1000', ...env });
  lib = await import('@gacp/db');
  lib.setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; } }) as any);
  const { createApp } = await import('../dist/main.js');
  const { hashPassword, totp } = await import('../dist/security.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await lib.migrate(db); await lib.seed(db);
  await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ('owner@example.test',$1,true)`, [await hashPassword('correct horse battery staple')]);
  app = await createApp(); await app.init(); srv = app.getHttpServer();
  token = (await request(srv).post('/auth/login').send({ email: 'owner@example.test', password: 'correct horse battery staple' }).expect(200)).body.token;
  const e = await request(srv).post('/auth/mfa/enrol').set('Authorization', `Bearer ${token}`).expect(200);
  await request(srv).post('/auth/mfa/verify').set('Authorization', `Bearer ${token}`).send({ code: totp(e.body.secret) }).expect(200);
}, 120_000);
afterAll(async () => { await app?.close(); await db?.end(); });
const admin = (m: 'get' | 'post', path: string) => (request(srv) as any)[m](path).set('Authorization', `Bearer ${token}`);
const signup = (email: string) => request(srv).post('/opportunities/signup').send({ email, consent: true, source: 'linkedin' });
const link = (email: string) => /confirm\?token=([A-Za-z0-9_-]+)/.exec(sent.filter((m) => m.to === email).at(-1).text)![1];
const status = async (email: string) => (await db.query(`SELECT status, stop_token, source FROM opportunity_subscribers WHERE email=$1`, [email])).rows[0];
const TEXT = 'Open buying needs of today: 20 tonnes of maize, Tanzania; office cleaning, England.';

describe('purchasing opportunity newsletter', () => {
  it('needs the tick and a confirmation, and is apart from the weekly picks', async () => {
    await request(srv).post('/opportunities/signup').send({ email: 'a@example.com' }).expect(400);
    expect((await signup('a@example.com').expect(200)).body.status).toBe('confirmation_sent');
    expect(await status('a@example.com')).toBeUndefined();
    await request(srv).get(`/opportunities/confirm?token=${link('a@example.com')}`).expect(200);
    expect(await status('a@example.com')).toMatchObject({ status: 'opted_in', source: 'linkedin' });
    expect((await db.query(`SELECT count(*)::int n FROM marketing_consent`)).rows[0].n).toBe(0);
    await db.query(`INSERT INTO marketing_consent (email, channel, status, source) VALUES ('shopper@example.com','email','opted_in','newsletter_double_opt_in')`);
    await request(srv).get('/opportunities/confirm?token=nope-nope-nope-nope-nope').expect(404);
  });

  it('sends today’s issue once to confirmed readers only, with a stop link', async () => {
    await signup('unconfirmed@example.com').expect(200);
    const now = new Date(); const date = lib.opportunityDate(now);
    await request(srv).post('/admin/opportunities/issues').send({ date, subject: 'Open needs', text: TEXT }).expect(401);
    await admin('post', '/admin/opportunities/issues').send({ date: '2026-01-01', subject: 'Open needs', text: TEXT }).expect(400);
    await admin('post', '/admin/opportunities/issues').send({ date, subject: 'Open needs', text: TEXT }).expect(200);
    await admin('post', '/admin/opportunities/issues').send({ date, subject: 'Other text', text: TEXT }).expect(400);
    const before = sent.length;
    expect(await lib.sendOpportunityIssue(db, env, new Date(now.getTime() + 2 * 86_400_000))).toEqual({ sent: 0, failed: 0 }); // never late
    expect(await lib.sendOpportunityIssue(db, {}, now)).toEqual({ sent: 0, failed: 0 }); // no mailbox: tried again next hour
    expect(await lib.sendOpportunityIssue(db, env, now)).toEqual({ sent: 1, failed: 0 });
    expect(await lib.sendOpportunityIssue(db, env, now)).toEqual({ sent: 0, failed: 0 }); // never twice
    const mails = sent.slice(before);
    expect(mails.map((m) => m.to)).toEqual(['a@example.com']);
    expect(mails[0].headers['List-Unsubscribe']).toContain('/api/opportunities/stop?token=');
    expect((await admin('get', '/admin/opportunities').expect(200)).body).toMatchObject({ signups: 2, confirmed: 1, stopped: 0, issues: [{ date, sent: 1, failed: 0 }] });
  });

  it('stops with one click, an old confirmation link does not restart it, a new sign-up does', async () => {
    const old = link2; const s = await status('a@example.com');
    await request(srv).post(`/opportunities/stop?token=${s.stop_token}`).expect(200);
    expect((await status('a@example.com')).status).toBe('opted_out');
    await request(srv).get(`/opportunities/confirm?token=${old()}`).expect(404);
    expect((await status('a@example.com')).status).toBe('opted_out');
    await signup('a@example.com').expect(200);
    await request(srv).get(`/opportunities/confirm?token=${link('a@example.com')}`).expect(200);
    expect((await status('a@example.com')).status).toBe('opted_in');
    await admin('post', `/admin/opportunities/issues/${lib.opportunityDate(new Date())}/withdraw`).send({}).expect(200);
    expect(await lib.sendOpportunityIssue(db, env, new Date())).toEqual({ sent: 0, failed: 0 });
  });
});
const link2 = () => /confirm\?token=([A-Za-z0-9_-]+)/.exec(sent.find((m) => m.to === 'a@example.com').text)![1];
