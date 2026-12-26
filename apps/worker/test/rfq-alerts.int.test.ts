/** RFQ alerts to verified suppliers (owner item 4, 17 Dec 2026). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { rfqSupplierAlerts, rfqMatches } from '../src/handlers/rfq-alerts.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = () => ({ db, env, now: new Date(), runId: 'r', agent: { code: 'A40' }, flags: {},
  log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
  getState: async () => ({}), setState: async () => {} }) as never;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

async function supplier(email: string, status: string, shipsTo: string[], categories: string[], alerts = true) {
  const uid = (await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ($1,'x',false) RETURNING id`, [email])).rows[0].id;
  return (await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, status, ships_to, categories, rfq_alerts, decided_at)
    VALUES ($1,$2,'US','Sam',$3,$4,$5,$6,now()) RETURNING id`, [uid, email.split('@')[1], status, shipsTo, categories, alerts])).rows[0].id;
}
async function rfq(text: string, country: string | null, confirmed = true) {
  return (await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, company, active, confirmed_at, expires_at)
    VALUES ('buyer@biz.test',$1,$1,150,'USD',$2,md5(random()::text),md5(random()::text),'business',50,'Buyer Inc',$3,$4, now() + interval '30 days') RETURNING id`,
    [text, country, confirmed, confirmed ? new Date() : null])).rows[0].id;
}

describe('RFQ alerts for verified suppliers', () => {
  it('matching: ships there and shares a word with categories or catalogue', () => {
    const r = { terms: 'office chairs', request_text: 'Mesh office chairs', country_code: 'US' };
    expect(rfqMatches(r, { ships_to: ['US'], categories: ['Office chair'], catalogue: [] })).toBe(true);
    expect(rfqMatches(r, { ships_to: ['GB'], categories: ['office'], catalogue: [] })).toBe(false);
    expect(rfqMatches(r, { ships_to: [], categories: ['kitchen'], catalogue: ['steel water bottle'] })).toBe(false);
    expect(rfqMatches(r, { ships_to: [], categories: [], catalogue: [] })).toBe(true);
  });

  it('one digest a day to matching verified suppliers, no buyer details, respects opt-out', async () => {
    const chairs = await supplier('sales@chairs.test', 'verified', ['US'], ['office chairs']);
    await supplier('sales@pending.test', 'pending', ['US'], ['office chairs']);
    await supplier('sales@quiet.test', 'verified', ['US'], ['office chairs'], false);
    await supplier('sales@uk-only.test', 'verified', ['GB'], ['office chairs']);
    await supplier('sales@kitchen.test', 'verified', ['US'], ['kitchen']);
    await rfq('Mesh office chairs with headrest', 'US');
    await rfq('Ergonomic office chair', 'US');
    await rfq('Office chairs, not confirmed', 'US', false);
    const r = await rfqSupplierAlerts(ctx());
    expect(r).toMatchObject({ emailed: 1, rfqs: 2 });
    expect(sent.map((m) => m.to)).toEqual(['sales@chairs.test']);
    expect(sent[0].subject).toBe('2 new requests for quotation on BuySense');
    expect(sent[0].text).toContain('Mesh office chairs with headrest: 50 units, deliver to US');
    expect(sent[0].text).not.toMatch(/buyer@biz\.test|Buyer Inc|150/);
    // Same day: nothing more. Next day with nothing new: nothing either.
    expect((await rfqSupplierAlerts(ctx())).emailed).toBe(0);
    await db.query(`UPDATE shopping_requests SET confirmed_at = confirmed_at - interval '2 days'`);
    await db.query(`UPDATE supplier_accounts SET last_rfq_alert_at = now() - interval '1 day' WHERE id=$1`, [chairs]);
    expect((await rfqSupplierAlerts(ctx())).emailed).toBe(0);
    await rfq('Office chair mats', 'US');
    expect((await rfqSupplierAlerts(ctx())).emailed).toBe(1);
    expect(sent[1].subject).toBe('1 new request for quotation on BuySense');
  });
});

describe('A request made on a company page (26 Dec 2026)', () => {
  it('reaches that company although it neither matches its words nor its delivery countries', async () => {
    await db.query(`UPDATE supplier_accounts SET rfq_alerts=false`);
    const s = await supplier('sales@premix.test', 'verified', ['IN'], ['food premix']);
    const id = await rfq('Vitamin blend for flour', 'KE');
    sent.length = 0;
    expect((await rfqSupplierAlerts(ctx())).emailed).toBe(0);
    await db.query(`UPDATE shopping_requests SET supplier_id=$2 WHERE id=$1`, [id, s]);
    expect((await rfqSupplierAlerts(ctx())).emailed).toBe(1);
    expect(sent[0].text).toContain('1. [Asked on your BuySense page] Vitamin blend for flour: 50 units, deliver to KE');
  });
});

describe('RFQ fee per request (owner 18 Dec 2026)', () => {
  it('asks the owner to set the fee; suppliers on the per-request terms hear of an RFQ only once the fee is set, and see it', async () => {
    await db.query(`UPDATE supplier_accounts SET rfq_alerts=false`);
    const lab = await supplier('rfq@lab.test', 'verified', [], ['drop testing']);
    await db.query(`UPDATE supplier_accounts SET terms_version='2026-12-18', terms_accepted_at=now() WHERE id=$1`, [lab]);
    const rid = await rfq('Drop testing for cartons', 'US');
    const acts: any[] = [];
    const c = () => ({ ...(ctx() as object), ownerAction: async (a: any) => { acts.push(a); return true; } }) as never;
    sent.length = 0;
    expect((await rfqSupplierAlerts(c())).emailed).toBe(0);
    expect(acts.find((a) => a.dedupeKey === `rfq-fee:${rid}`)).toMatchObject({ title: expect.stringMatching(/^Set the BuySense fee for RFQ: Drop testing/) });
    await db.query(`UPDATE shopping_requests SET rfq_fee_rate=0.025 WHERE id=$1`, [rid]);
    expect((await rfqSupplierAlerts(c())).emailed).toBe(1);
    expect(sent[0].to).toBe('rfq@lab.test');
    expect(sent[0].text).toContain('Drop testing for cartons: 50 units, deliver to US, BuySense fee 2.5% on a completed order');
  });
});
