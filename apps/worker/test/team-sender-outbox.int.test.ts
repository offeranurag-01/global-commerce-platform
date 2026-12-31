/** Owner 31 Dec 2026: "Team BuySense" as sender for buyers and sellers; press, talks and partners keep the owner's name per email. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, sendOwnerOutbox, sendMail } from '@gacp/db';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', MAIL_FROM: 'Old Name <info@buysense.test>' };
let db: pg.Pool;
const sent: any[] = [];

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('Team BuySense sender', () => {
  it('automatic emails show Team BuySense, even when MAIL_FROM still names a person', async () => {
    await sendMail(db, env, { kind: 'request_confirm', to: 'buyer@contact.test', subject: 'Your request', text: 'Thanks' });
    expect(sent.at(-1).from).toBe('Team BuySense <info@buysense.test>');
  });
  it('a queued email without a sender name shows Team BuySense; one with a name shows that name', async () => {
    await db.query(`INSERT INTO owner_outbox (to_email, cc, subject, body, requested_by, priority, from_name) VALUES
      ('seller@contact.test', '{}', 'Steel pipes for a buyer in Kenya', 'Hello, we have a buyer for steel pipes in Kenya.', 'test', 'normal', NULL),
      ('editor@press.test', '{}', 'Founder story for your list', 'Hello, here is the founder story you asked for.', 'test', 'normal', 'Anurag Srivastava')`);
    const r = await sendOwnerOutbox(db, env, 10);
    expect(r.sent).toBe(2);
    const by = Object.fromEntries(sent.slice(-2).map((m) => [m.to, m.from]));
    expect(by['seller@contact.test']).toBe('Team BuySense <info@buysense.test>');
    expect(by['editor@press.test']).toBe('Anurag Srivastava <info@buysense.test>');
  });
  it('a sender name with an address or odd characters is not used', async () => {
    await sendMail(db, env, { kind: 'owner_message', to: 'x@contact.test', subject: 'Hello there', text: 'Hi', fromName: 'Evil <a@b.c>' });
    expect(sent.at(-1).from).toBe('Team BuySense <info@buysense.test>');
  });
});
