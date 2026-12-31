/** Tender alerts (S12.8): only suppliers that ticked the box, only new matching notices, no buyer details, once a day. */
import { it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { tenderAlerts } from '../src/handlers/tender-alerts.js';

let db: pg.Pool; const sent: any[] = [];
const env = { SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', SITE_URL: 'https://buysense.online' };
const ctx = () => ({ db, env, now: new Date() }) as never;
beforeAll(async () => {
  db = new pg.Pool({ connectionString: process.env.TEST_DATABASE_URL });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });
async function supplier(email: string, on: boolean, categories: string[], status = 'verified') {
  const u = (await db.query(`INSERT INTO users (email, password_hash) VALUES ($1,'x') RETURNING id`, [email])).rows[0].id;
  await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, status, categories, tender_alerts, last_tender_alert_at) VALUES ($1,$2,'IN','S',$3,$4,$5, now() - interval '1 day')`, [u, email.split('@')[1], status, categories, on]);
}
const tender = (title: string, added: string, days = 20) => db.query(`INSERT INTO open_tenders (source, external_id, country_code, buyer_name, title, category, closes_at, published_on, notice_url, created_at)
  VALUES ('contracts_finder_tender', gen_random_uuid()::text, 'GB', 'Northtown Council', $1, 'goods', now() + make_interval(days => $3), current_date, 'https://notice.test/1', now() - $2::interval)`, [title, added, days]);

it('sends one email a day with new matching tenders to suppliers that asked for it', async () => {
  await supplier('a@lights.test', true, ['LED lights']); await supplier('b@quiet.test', false, ['LED lights']);
  await supplier('c@pending.test', true, ['LED lights'], 'pending'); await supplier('d@chairs.test', true, ['chairs']);
  await tender('Northtown Council: LED street lights', '1 hour'); await tender('Old LED lights', '3 days'); await tender('LED lights closing now', '1 hour', 2);
  expect(await tenderAlerts(ctx())).toEqual({ suppliers: 2, emailed: 1 });
  expect(sent.map((m) => m.to)).toEqual(['a@lights.test']); expect(sent[0].subject).toBe('1 new public tender that may fit lights.test');
  expect(sent[0].text).toContain('LED street lights, United Kingdom'); expect(sent[0].text).not.toMatch(/Northtown|notice\.test|Old LED|closing now/);
  expect((await tenderAlerts(ctx())).emailed).toBe(0); expect(sent).toHaveLength(1);
});
