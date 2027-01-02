/** WhatsApp through Meta's Cloud API (S17.6), against a local stand-in for Meta. All people and messages are synthetic. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import http from 'node:http';
import { createHmac, randomBytes, randomUUID } from 'node:crypto';

const SECRET = 'app-secret-test'; const TOKEN = 'token-test'; const NUM = '1000001'; const A = '919000000001'; const B = '919000000002';
const calls: string[] = []; let onApp = false; const sent: any[] = []; let mode: 'ok' | 'refuse' | 'hang' = 'ok';
const meta = http.createServer((req, res) => { let b = ''; req.on('data', (c) => (b += c)); req.on('end', () => {
  if (mode === 'hang') return void req.socket.destroy();
  const send = (o: unknown, code = 200) => { res.statusCode = code; res.setHeader('content-type', 'application/json'); res.end(JSON.stringify(o)); };
  if (req.headers.authorization === `Bearer ${TOKEN}` && req.url !== `/v26.0/${NUM}/messages`) { calls.push(`${req.method} ${req.url} ${b}`); return send(req.method === 'GET' ? { is_on_biz_app: onApp, platform_type: 'CLOUD_API' } : { success: true }); }
  if (req.headers.authorization !== `Bearer ${TOKEN}` || req.url !== `/v26.0/${NUM}/messages`) return send({ error: { code: 190 } }, 401);
  if (mode === 'refuse') return send({ error: { code: 131047, message: `secret ${TOKEN}` } }, 400);
  sent.push(JSON.parse(b)); send({ messages: [{ id: `wamid.out${sent.length}` }] });
}); });
let db: pg.Pool; let app: any; let srv: any; const mails: any[] = [];
const now = () => String(Math.floor(Date.now() / 1000));
const hook = (value: any, o: { field?: string; secret?: string; num?: string } = {}) => {
  const raw = JSON.stringify({ object: 'whatsapp_business_account', entry: [{ id: '1', changes: [{ field: o.field ?? 'messages', value: { metadata: { phone_number_id: o.num ?? NUM }, ...value } }] }] });
  return request(srv).post('/webhooks/whatsapp').set('content-type', 'application/json').set('x-hub-signature-256', 'sha256=' + createHmac('sha256', o.secret ?? SECRET).update(raw).digest('hex')).send(raw);
};
const inbound = (from: string, body: string, id = randomUUID(), timestamp = now()) => ({ contacts: [{ wa_id: from, profile: { name: 'Synthetic Person' } }], messages: [{ from, id, timestamp, type: 'text', text: { body } }] });
let ctl: any;
const reply = (contact: string, text: string, extra: any = {}) => ctl.reply(contact, { text, requestId: randomUUID(), ...extra }, { user: { id: adminId }, ip: '127.0.0.1' });
let adminId: string; let mailFails = 0;

beforeAll(async () => {
  await new Promise<void>((r) => meta.listen(0, '127.0.0.1', () => r()));
  Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000',
    META_GRAPH_BASE: `http://127.0.0.1:${(meta.address() as any).port}`, META_GRAPH_VERSION: 'v26.0', OWNER_REPORT_EMAIL: 'owner@example.test', SMTP_USER: 'box@example.test', SMTP_PASSWORD: 'x' });
  delete process.env.WHATSAPP_API;
  const { migrate, seed, setMailTransportForTests } = await import('@gacp/db');
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { if (mailFails > 0) { mailFails--; throw new Error('451 try again'); } mails.push(m); return { messageId: `<${mails.length}>` }; }, verify: async () => true }));
  const { createApp } = await import('../dist/main.js'); const mod = await import('../dist/whatsapp.controller.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await migrate(db); await seed(db);
  adminId = (await db.query(`INSERT INTO users (email, password_hash) VALUES ('admin@example.test','x') RETURNING id`)).rows[0].id;
  app = await createApp(); await app.init(); srv = app.getHttpServer(); ctl = app.get(mod.WhatsappAdminController);
});
afterAll(async () => { await app?.close(); await db?.end(); meta.close(); });

describe('WhatsApp messages (Meta Cloud API)', () => {
  it('is off by default, and its admin pages need a signed-in admin', async () => {
    await hook(inbound(A, 'hello')).expect(503);
    await request(srv).get('/admin/whatsapp/chats').expect(401);
    await request(srv).post(`/admin/whatsapp/chats/${A}/reply`).send({ text: 'x' }).expect(401);
    Object.assign(process.env, { WHATSAPP_API: 'on', WHATSAPP_PHONE_NUMBER_ID: NUM, WHATSAPP_ACCESS_TOKEN: TOKEN, WHATSAPP_APP_SECRET: SECRET, WHATSAPP_VERIFY_TOKEN: 'our-word' });
  });
  it('answers Meta\u2019s address check only with our word', async () => {
    const q = (t: string) => request(srv).get('/webhooks/whatsapp').query({ 'hub.mode': 'subscribe', 'hub.verify_token': t, 'hub.challenge': '12345' });
    expect((await q('our-word').expect(200)).text).toBe('12345'); await q('wrong').expect(403);
  });
  it('refuses unsigned messages and ignores other numbers', async () => {
    await hook(inbound(A, 'hi'), { secret: 'wrong' }).expect(403);
    expect((await hook(inbound(A, 'hi'), { num: '999' }).expect(200)).body.stored).toBe(0);
  });
  it('stores a message once, encrypted, and emails the owner without a live link', async () => {
    const v = inbound(A, 'Need 500 bags, see https://bad.example', 'wamid.in1');
    expect((await hook(v).expect(200)).body.stored).toBe(1); expect((await hook(v).expect(200)).body.stored).toBe(0);
    const r = (await db.query(`SELECT body_enc FROM whatsapp_messages`)).rows; expect(r).toHaveLength(1); expect(r[0].body_enc).not.toContain('bags');
    await expect.poll(() => mails.length).toBe(1);
    expect(mails[0].subject).toBe('New WhatsApp message from number ending 0001'); expect(mails[0].text).not.toContain('https://bad.example');
    expect((await ctl.chats()).chats[0]).toMatchObject({ contact: A, name: 'Synthetic Person', waiting: true, last: 'Need 500 bags, see https://bad.example' });
  });
  it('sends a reply once, and follows its status without stepping back', async () => {
    const requestId = randomUUID();
    await reply(A, 'Thank you. Which size do you need?', { requestId }); expect((await reply(A, 'again', { requestId })).duplicate).toBe(true);
    expect(sent).toHaveLength(1); expect(sent[0]).toMatchObject({ to: A, type: 'text', text: { body: 'Thank you. Which size do you need?' } });
    for (const status of ['read', 'delivered']) await hook({ statuses: [{ id: 'wamid.out1', status }] }).expect(200);
    expect((await ctl.chat(A)).messages.at(-1)).toMatchObject({ status: 'read', origin: 'site' }); expect((await ctl.chats()).chats[0].waiting).toBe(false);
  });
  it('holds money and promises until the owner\u2019s yes is confirmed', async () => {
    await expect(reply(A, 'We can offer USD 5 per bag')).rejects.toMatchObject({ status: 409 }); expect(sent).toHaveLength(1);
    await reply(A, 'We can offer USD 5 per bag', { ownerApproved: true }); expect(sent).toHaveLength(2);
  });
  it('never writes first, after 24 hours, or after STOP', async () => {
    await expect(reply(B, 'Hello')).rejects.toMatchObject({ status: 403 });
    await hook(inbound(B, 'old question', randomUUID(), String(Math.floor(Date.now() / 1000) - 25 * 3600))).expect(200);
    await expect(reply(B, 'Hello')).rejects.toMatchObject({ status: 403 });
    await db.query(`INSERT INTO whatsapp_consents (phone, source, wording, wording_version) VALUES ($1,'rfq','w','v')`, [A]);
    await hook(inbound(A, 'STOP.')).expect(200);
    await expect(reply(A, 'Hello')).rejects.toMatchObject({ status: 403 }); expect(sent).toHaveLength(2);
    expect((await db.query(`SELECT 1 FROM whatsapp_consents WHERE phone=$1 AND withdrawn_at IS NULL`, [A])).rowCount).toBe(0);
  });
  it('shows replies typed on the phone, and says so when a send fails or is unknown', async () => {
    await hook({ message_echoes: [{ to: B, id: 'wamid.echo', timestamp: now(), type: 'text', text: { body: 'typed on phone' } }] }, { field: 'smb_message_echoes' }).expect(200);
    expect((await ctl.chat(B)).messages.at(-1)).toMatchObject({ origin: 'phone_app', text: 'typed on phone' });
    await hook(inbound(B, 'new question')).expect(200);
    mode = 'refuse'; const e = await reply(B, 'one').catch((x: any) => x); expect(e.message).toContain('131047'); expect(e.message).not.toContain(TOKEN);
    mode = 'hang'; await expect(reply(B, 'two')).rejects.toMatchObject({ status: 503 }); mode = 'ok';
    expect((await ctl.chat(B)).messages.filter((m: any) => m.origin === 'site').map((m: any) => m.status)).toEqual(['failed', 'unknown']);
  });
  it('answers a person who hides their number behind a username', async () => {
    const U = 'IN.13491208655302741918';
    await hook({ contacts: [{ user_id: U, profile: { name: 'Synthetic', username: 'synthetic' } }], messages: [{ from_user_id: U, id: 'wamid.u1', timestamp: now(), type: 'text', text: { body: 'hello' } }] }).expect(200);
    await reply(U, 'Which item do you need?'); expect(sent.at(-1)).toMatchObject({ recipient: U }); expect(sent.at(-1).to).toBeUndefined();
  });
  it('stores older chats once, on the right side, without emails', async () => {
    const n = mails.length; const C = '919000000003'; const OWN = '919000000009'; const ts = String(Math.floor(Date.now() / 1000) - 5 * 86400);
    const v = { metadata: { phone_number_id: NUM, display_phone_number: OWN }, history: [{ metadata: { phase: 1 }, threads: [{ id: C, messages: [
      { from: C, id: 'wamid.h1', timestamp: ts, type: 'text', text: { body: 'old question' }, history_context: { status: 'read' } },
      { from: OWN, id: 'wamid.h2', timestamp: String(+ts + 60), type: 'text', text: { body: 'old answer' }, history_context: { status: 'delivered' } }] }] }] };
    expect((await hook(v, { field: 'history' }).expect(200)).body.stored).toBe(2); expect((await hook(v, { field: 'history' }).expect(200)).body.stored).toBe(0);
    expect((await ctl.chat(C)).messages.map((m: any) => [m.direction, m.text, m.status])).toEqual([['in', 'old question', 'received'], ['out', 'old answer', 'delivered']]);
    const big = Array.from({ length: 1500 }, (_, i) => ({ from: C, id: `wamid.big${i}`, timestamp: ts, type: 'text', text: { body: 'x'.repeat(100) } }));
    expect((await hook({ history: [{ threads: [{ id: C, messages: big }] }] }, { field: 'history' }).expect(200)).body.stored).toBe(1500);
    await db.query(`DELETE FROM whatsapp_messages WHERE wa_message_id LIKE 'wamid.big%'`);
    await request(srv).post('/webhooks/phone').set('content-type', 'application/json').send(JSON.stringify({ x: 'y'.repeat(200_000) })).expect(413);
    expect((await hook({ history: [{ errors: [{ code: 2593109 }] }] }, { field: 'history' }).expect(200)).body.stored).toBe(0);
    await new Promise((r) => setTimeout(r, 100)); expect(mails.filter((m) => m.subject.endsWith('0003'))).toHaveLength(0); expect(mails.length).toBeGreaterThanOrEqual(n);
    await expect(reply(C, 'Hello')).rejects.toMatchObject({ status: 403 });
  });
  it('finishes the linking only for a number that is still in the phone app, and never registers it', async () => {
    const go = () => ctl.finishLinking({ user: { id: adminId }, ip: '127.0.0.1' });
    await request(srv).post('/admin/whatsapp/chats/finish-linking').expect(401);
    await expect(go()).rejects.toMatchObject({ status: 503 }); process.env.WHATSAPP_ACCOUNT_ID = '2000002';
    await expect(go()).rejects.toMatchObject({ status: 409 }); expect(calls.filter((x) => x.startsWith('POST'))).toHaveLength(0);
    onApp = true; expect(await go()).toMatchObject({ messages: 'on', oldChats: 'asked' });
    expect(calls.filter((x) => x.startsWith('POST')).map((x) => x.split(' ')[1])).toEqual(['/v26.0/2000002/subscribed_apps', `/v26.0/${NUM}/smb_app_data`]); expect(calls.join()).not.toContain('register');
  });
  it('writes first only with consent and an approved text, within the limits', async () => {
    const P = (n: number) => `86130000000${10 + n}`; let hi = 0;
    const first = (phone: string, extra: any = {}) => ctl.first({ phone, template: 'asked_for_whatsapp', values: ['Synthetic', `fans ${hi++}`], requestId: randomUUID(), ...extra }, { user: { id: adminId }, ip: '127.0.0.1' });
    const why = 'Their email of 31 December to info@'; const n = sent.length;
    await request(srv).post('/admin/whatsapp/chats/first').send({}).expect(401);
    await expect(first(P(1))).rejects.toMatchObject({ status: 403 }); await expect(first(P(1), { invited: 'yes' })).rejects.toMatchObject({ status: 400 });
    await expect(first(P(1), { invited: why, values: ['Synthetic', 'a\nb'] })).rejects.toMatchObject({ status: 400 });
    await expect(first(P(1), { invited: why, values: ['Synthetic', 'fans at USD 50'] })).rejects.toMatchObject({ status: 409 }); expect(sent).toHaveLength(n);
    const requestId = randomUUID(); await first(`+${P(1)}`, { invited: why, requestId }); expect((await first(P(1), { invited: why, requestId })).duplicate).toBe(true); expect(sent).toHaveLength(n + 1);
    expect(sent.at(-1)).toMatchObject({ to: P(1), type: 'template', template: { name: 'asked_for_whatsapp_lines', language: { code: 'en' }, components: [{ type: 'body', parameters: [{ type: 'text', text: 'Synthetic' }, { type: 'text' }] }] } });
    expect((await ctl.chat(P(1))).messages[0].text).toContain('Hello Synthetic,\n\nThis is Team BuySense.\n\n');
    expect((await db.query(`SELECT source, wording FROM whatsapp_consents WHERE phone=$1`, [P(1)])).rows).toEqual([{ source: 'invited', wording: why }]);
    await expect(first(P(1))).rejects.toMatchObject({ status: 409 }); // same person, same day
    await db.query(`UPDATE whatsapp_messages SET at = at - interval '3 days' WHERE contact=$1`, [P(1)]); await first(P(1));
    await db.query(`UPDATE whatsapp_messages SET at = at - interval '3 days' WHERE contact=$1`, [P(1)]); await expect(first(P(1))).rejects.toMatchObject({ message: expect.stringContaining('twice') });
    // They answer: reply for free instead. They stop: nothing more, not even with a new note.
    await hook(inbound(P(1), 'yes')).expect(200); await expect(first(P(1))).rejects.toMatchObject({ message: expect.stringContaining('reply there') });
    await hook(inbound(P(1), 'STOP')).expect(200); await expect(first(P(1), { invited: why })).rejects.toMatchObject({ status: 403 });
    mode = 'refuse'; await expect(first(P(2), { invited: why })).rejects.toMatchObject({ status: 503 }); mode = 'ok'; // a refused one does not count
    const r = await Promise.allSettled(Array.from({ length: 7 }, (_, k) => first(P(k + 3), { invited: why })));
    expect(r.filter((x) => x.status === 'fulfilled')).toHaveLength(5); expect(sent).toHaveLength(n + 7);
  });
  it('has the alert email out before it answers Meta, tries twice, and shows a miss in Admin', async () => {
    const n = mails.length; const [x, y] = ['919000000071', '919000000072'];
    mailFails = 1; await hook(inbound(x, 'hello')).expect(200);
    expect(mails).toHaveLength(n + 1); expect((await ctl.chats()).lastAlert).toMatchObject({ status: 'sent' });
    mailFails = 2; await hook(inbound(y, 'hello')).expect(200);
    expect(mails).toHaveLength(n + 1); expect((await ctl.chats()).lastAlert).toMatchObject({ status: 'failed', error: '451 try again' });
    mailFails = 0; await hook(inbound(y, 'again')).expect(200); expect(mails).toHaveLength(n + 2); // a miss does not start the 30-minute pause
  });
  it('sorts BuySense enquiries by rule, shows what is missing and when to follow up, and sends nothing', async () => {
    const [b, y, f, u] = ['919000000081', '919000000082', '919000000083', '919000000084']; const n = sent.length; const m = mails.length;
    const of = async (c: string) => (await ctl.chats()).chats.find((x: any) => x.contact === c); const hours = (x: any) => Math.round((+new Date(x.enquiry.followUpAt) - Date.now()) / 36e5);
    await hook(inbound(b, 'Hi BuySense, I want to buy: cotton bags')).expect(200);
    expect((await of(b)).enquiry).toMatchObject({ kind: 'buyer', by: 'rule', status: 'open', assignedTo: 'Buyer team', missing: [expect.stringContaining('quantity'), expect.stringContaining('delivered')] }); expect(hours(await of(b))).toBe(2);
    await hook(inbound(b, '500 pieces, delivery to Pune')).expect(200); expect((await of(b)).enquiry).toMatchObject({ missing: [], draft: null });
    // The owner's other business: filed apart, its words not shown in the list, no alert.
    expect(mails).toHaveLength(m + 1); await hook(inbound(y, 'Tell me about AI Yuva')).expect(200); expect(mails).toHaveLength(m + 1); expect(await of(y)).toMatchObject({ last: '', enquiry: { kind: 'other', missing: [] } });
    await db.query(`INSERT INTO whatsapp_consents (phone, source, wording, wording_version) VALUES ($1,'supplier','w','v')`, [f]); await hook(inbound(f, 'hello')).expect(200);
    expect((await of(f)).enquiry).toMatchObject({ kind: 'supplier', reason: 'ticked the box on our supplier form' });
    await hook(inbound(u, 'hello')).expect(200); expect((await of(u)).enquiry).toBeNull(); expect(sent).toHaveLength(n);
    // By hand: kept against later rules. Our reply moves the follow-up, STOP closes, a new message opens again.
    const sort = (c: string, x: any) => ctl.sort(c, x, { user: { id: adminId }, ip: '127.0.0.1' });
    await request(srv).post(`/admin/whatsapp/chats/${u}/sort`).send({ kind: 'buyer' }).expect(401); await expect(sort(u, { kind: 'friend' })).rejects.toMatchObject({ status: 400 }); await expect(sort('919000000099', { kind: 'buyer' })).rejects.toMatchObject({ status: 400 });
    await sort(u, { kind: 'supplier', assignedTo: 'Solar desk' }); await hook(inbound(u, 'Hi BuySense, I want to buy: fans')).expect(200); expect((await of(u)).enquiry).toMatchObject({ kind: 'supplier', by: 'admin', assignedTo: 'Solar desk' });
    await reply(b, 'Thank you, we have started searching.'); expect(hours(await of(b))).toBe(48);
    await sort(b, { kind: 'buyer', status: 'closed' }); expect((await of(b)).enquiry).toMatchObject({ status: 'closed', followUpAt: null });
    await hook(inbound(b, 'One more question')).expect(200); expect((await of(b)).enquiry.status).toBe('open');
    await hook(inbound(b, 'STOP')).expect(200); expect((await of(b)).enquiry).toMatchObject({ status: 'closed', followUpAt: null });
    expect((await db.query(`SELECT kind FROM whatsapp_enquiries WHERE reason='we wrote first'`)).rows.every((r: any) => r.kind === 'supplier' || r.kind === 'buyer')).toBe(true);
  });
});
