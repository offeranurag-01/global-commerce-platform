/** AI phone line: a finished call reaches the owner by email (owner, 29 Dec 2026). Synthetic calls only. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import request from 'supertest';
import pg from 'pg';
import { createHash, randomBytes, randomUUID } from 'node:crypto';

const AGENT = randomUUID();
let db: pg.Pool; let app: any; let srv: any; let sent: any[] = []; let failNext = 0;
const call = (over: Record<string, unknown> = {}) => ({
  id: randomUUID(), agent_id: AGENT, status: 'completed', conversation_duration: 106.2, created_at: '2026-12-29T07:16:00Z',
  transcript: 'assistant: Hello\nuser: I want 600 solar panels', summary: 'Wants 600 solar panels in Bareilly.',
  extracted_data: { Enquiry: { Item: { subjective: 'solar panels' }, Quantity: { objective: 600 }, Company: { subjective: null } } },
  telephony_data: { from_number: '+910000001234', to_number: '+910000005678', call_type: 'inbound' }, ...over,
});
const post = (b: unknown) => request(srv).post('/webhooks/phone-call').send(b as object);

beforeAll(async () => {
  Object.assign(process.env, { NODE_ENV: 'test', DATABASE_URL: process.env.TEST_DATABASE_URL, APP_ENCRYPTION_KEY: randomBytes(32).toString('base64'), RATE_LIMIT_PER_MINUTE: '10000',
    SMTP_USER: 'info@example.test', SMTP_PASSWORD: 'x', OWNER_REPORT_EMAIL: 'owner@example.test', PHONE_AGENT_ID_SHA256: createHash('sha256').update(AGENT).digest('hex') });
  const m = await import('@gacp/db');
  m.setMailTransportForTests(() => ({ sendMail: async (x) => { if (failNext > 0) { failNext--; throw new Error('smtp down'); } sent.push(x); return { messageId: randomUUID() }; }, verify: async () => true }));
  const { createApp } = await import('../dist/main.js');
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await m.migrate(db); await m.seed(db);
  app = await createApp(); await app.init(); srv = app.getHttpServer();
});
afterAll(async () => { for (const k of ['SMTP_USER', 'SMTP_PASSWORD', 'PHONE_AGENT_ID_SHA256', 'OWNER_REPORT_EMAIL']) delete process.env[k]; await app?.close(); await db?.end(); });
beforeEach(async () => { sent = []; failNext = 0; await db.query(`DELETE FROM email_log`); });

describe('phone call webhook', () => {
  it('emails the owner once per finished call, with a copy to the business mailbox', async () => {
    const c = call();
    expect((await post(c).expect(200)).body).toEqual({ ok: true, emailed: true });
    expect((await post(c).expect(200)).body).toMatchObject({ duplicate: true });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'owner@example.test', cc: ['info@example.test'], subject: 'Phone call from number ending 1234, 1 min 46 s' });
    for (const s of ['+910000001234', '12:46', 'Wants 600 solar panels', 'Item: solar panels', 'Quantity: 600', 'I want 600 solar panels']) expect(sent[0].text).toContain(s);
    expect(sent[0].text).not.toContain('Company:');
  });
  it('ignores other assistants, unfinished calls, browser tests and junk', async () => {
    for (const b of [call({ agent_id: randomUUID() }), call({ status: 'in-progress' }), call({ status: 'call-disconnected' }), call({ telephony_data: null }), call({ id: 'x' }), {}, []]) {
      expect((await post(b).expect(200)).body.ignored).toBeTruthy();
    }
    expect(sent).toHaveLength(0);
  });
  it('tells the owner about a call that failed, and shows caller text as plain text', async () => {
    await post(call({ status: 'balance-low', transcript: '', summary: '<script>x</script>', extracted_data: null })).expect(200);
    expect(sent[0].subject).toContain('Phone call not completed');
    expect(sent[0].text).toContain('Status: balance-low');
    expect(sent[0].html).not.toContain('<script>x');
  });
  it('never turns a web address in the call text into a link or a button', async () => {
    const bad = '[[Pay here|https://evil.test/pay]]';
    await post(call({ transcript: `${bad}\nsee https://evil.test/a`, summary: `Go to http://evil.test/b\n\n${bad}`, extracted_data: { Enquiry: { Site: { subjective: 'https://evil.test/c' } } } })).expect(200);
    expect(sent[0].html).not.toMatch(/href="[^"]*evil/);
    expect(sent[0].text).not.toMatch(/https?:\/\/evil/);
    expect(sent[0].html).toContain('href="https://platform.bolna.ai/agent-executions"');
  });
  it('tries a failed email again, and answers with an error if it still fails', async () => {
    failNext = 1; await post(call()).expect(200); expect(sent).toHaveLength(1);
    failNext = 2; const c = call(); await post(c).expect(503);
    await post(c).expect(200); expect(sent).toHaveLength(2);
  });
  it('stops at 60 call emails in 24 hours', async () => {
    await db.query(`INSERT INTO email_log (kind, to_email, subject, status, related_id) SELECT 'owner_alert','owner@example.test','t','sent','call:synthetic-'||g FROM generate_series(1,60) g`);
    expect((await post(call()).expect(200)).body.ignored).toBe('daily limit');
    expect(sent).toHaveLength(0);
  });
});
