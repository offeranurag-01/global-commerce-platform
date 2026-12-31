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

describe('outbox hourly cap (coordinator 31 Dec)', () => {
  it('sends at most the hourly number of queued emails (5 set in Admin), replies first; the rest wait for the next run', async () => {
    await db.query(`DELETE FROM owner_outbox`);
    const pr = ['normal', 'normal', 'bulk', 'normal', 'reply', 'normal', 'deal', 'normal'];
    for (const [i, p] of pr.entries())
      await db.query(`INSERT INTO owner_outbox (to_email, cc, subject, body, requested_by, priority) VALUES ($1, '{}', $2, 'Hello, this is a test email body.', 'test', $3)`, [`cap${i}@contact.test`, `Cap test ${i}`, p]);
    await db.query(`INSERT INTO system_settings (key, value, updated_at) VALUES ('owner_outbox_per_hour', '{"perHour":5}', now())
      ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`);
    const before = sent.length;
    expect(await sendOwnerOutbox(db, env, 20)).toEqual({ sent: 5, failed: 0 });
    const first = sent.slice(before).map((m) => m.to);
    expect(first[0]).toBe('cap4@contact.test'); // the reply
    expect(first[1]).toBe('cap6@contact.test'); // then the live deal
    expect(first).not.toContain('cap2@contact.test'); // bulk waits
    // Same hour: nothing more goes, three stay queued.
    expect(await sendOwnerOutbox(db, env)).toEqual({ sent: 0, failed: 0, waiting: 3 });
    // An hour later the rest go.
    await db.query(`UPDATE owner_outbox SET sent_at = sent_at - interval '1 hour' WHERE status='sent'`);
    expect(await sendOwnerOutbox(db, env)).toEqual({ sent: 3, failed: 0 });
  });
});

describe('outbox hourly default', () => {
  it('without a setting the sender sends 8 an hour (owner 31 Dec)', async () => {
    await db.query(`DELETE FROM owner_outbox`); await db.query(`DELETE FROM system_settings WHERE key='owner_outbox_per_hour'`);
    for (let i = 0; i < 10; i++)
      await db.query(`INSERT INTO owner_outbox (to_email, cc, subject, body, requested_by, priority) VALUES ($1, '{}', $2, 'Hello, this is a test email body.', 'test', 'normal')`, [`d${i}@contact.test`, `Default test ${i}`]);
    expect(await sendOwnerOutbox(db, env)).toEqual({ sent: 8, failed: 0 });
  });
});
