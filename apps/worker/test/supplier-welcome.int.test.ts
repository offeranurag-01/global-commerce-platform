/** Owner 23 Dec 2026: "we can find buyers or sellers within 24-48 hours": every new supplier gets matching buyers or an honest "nothing yet". Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { supplierWelcomeMatches } from '../src/handlers/supplier-welcome.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool; const sent: any[] = [];
const ctx = () => ({ db, env, now: new Date(), runId: null, agent: { code: 'A40' }, flags: {}, log: async () => {}, recordCost: async () => {}, ownerAction: async () => true,
  enqueueTask: async () => {}, getState: async () => ({}), setState: async () => {} }) as never;

async function supplier(email: string, company: string, categories: string[], status = 'pending') {
  const u = (await db.query(`INSERT INTO users (email, password_hash, email_verified_at) VALUES ($1,'x',now()) RETURNING id`, [email])).rows[0].id;
  await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, kind, categories, status) VALUES ($1,$2,'IN','X','manufacturer',$3,$4)`, [u, company, categories, status]);
}

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('new supplier first buyer matches (owner 23 Dec)', () => {
  it('sends matching open requests and how many likely buyers (no buyer names or contact details), or an honest "nothing yet"; once per supplier', async () => {
    await db.query(`INSERT INTO shopping_requests (kind, email, request_text, terms, quantity, max_price, currency_code, country_code, active, confirmed_at, expires_at, stop_token, confirm_token, company)
      VALUES ('business','secret-buyer@bigco.test','Kraft paper mailer boxes for BigCo Secret','kraft paper mailer box',5000,0.5,'USD','AE',true,now(),now()+interval '30 days','t1','c1','BigCo Secret')`);
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by)
      VALUES ('Gulf Packaging Traders','https://gulfpack.example','gulfpack.example','AE','packaging buyers',ARRAY['kraft paper'],'buy@gulfpack.example','https://gulfpack.example/contact','test')`);
    await supplier('s1@paper.test', 'Paper Mills India', ['kraft paper', 'mailer boxes']);
    await supplier('s2@hoist.test', 'Hoist Works', ['chain hoists']);
    const r = await supplierWelcomeMatches(ctx());
    expect(r).toEqual({ suppliers: 2, emailed: 2, withMatches: 1 });
    const m1 = sent.find((m) => m.to === 's1@paper.test');
    expect(m1.subject).toMatch(/open buyer requests for Paper Mills India/);
    expect(m1.text).toContain('Kraft paper mailer boxes for [shared once the order is final]: 5000 units, deliver to AE');
    expect(m1.text).toContain('We know 1 company that may need what you sell (United Arab Emirates)');
    expect(m1.text).toContain('once the order is final and both sides have agreed to our terms');
    expect(m1.text).toMatch(/as soon as we have verified your company/);
    expect(m1.text).not.toMatch(/secret-buyer|BigCo Secret|gulfpack|Gulf Packaging|0\.5/);
    const m2 = sent.find((m) => m.to === 's2@hoist.test');
    expect(m2.text).toMatch(/Nothing matching yet\. We keep looking/);
    expect(await supplierWelcomeMatches(ctx())).toEqual({ suppliers: 0, emailed: 0, withMatches: 0 });
  });

  it('23 Dec: broad words are not a match; companies from public sources are never called buyer requests', async () => {
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by) VALUES
      ('Threads Apparel','https://threads.example','threads.example','US','textiles and apparel brands','{}','a@threads.example','https://threads.example','test'),
      ('Kit Hardware','https://kit.example','kit.example','US','IT hardware buyers',ARRAY['computer systems'],'a@kit.example','https://kit.example','test'),
      ('Bright School','https://bright.example','bright.example','IN','primary and secondary education',ARRAY['teacher training'],'a@bright.example','https://bright.example','test')`);
    await supplier('hello@able.test', 'Able', ['App development', 'Website design', 'AI workflow automation']);
    await supplier('info@learn.test', 'Learn AI', ['AI training for teachers']);
    await supplierWelcomeMatches(ctx());
    const able = sent.find((m) => m.to === 'hello@able.test');
    expect(able.text).not.toMatch(/Threads Apparel|Kit Hardware/);
    const learn = sent.find((m) => m.to === 'info@learn.test');
    expect(learn.subject).toBe('BuySense: companies that may need what Learn AI sells');
    expect(learn.text).toContain('There are no open buyer requests for what you sell right now');
    expect(learn.text).toContain('We know 1 company that may need what you sell (India)');
    expect(learn.text).toContain('it has not asked for it yet'); expect(learn.text).not.toMatch(/Bright School|bright\.example/);
  });
});
