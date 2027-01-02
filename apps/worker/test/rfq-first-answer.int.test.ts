/** RFQ first answer within 20 minutes (owner 17 Dec 2026 17:34 UTC). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { rfqFirstAnswers, composeFirstAnswer, matchWords } from '../src/handlers/rfq-first-answer.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = () => ({ db, env, now: new Date(), runId: 'r', agent: { code: 'A40' }, flags: {}, log: async () => {}, recordCost: async () => {}, ownerAction: async () => true,
  enqueueTask: async () => {}, getState: async () => ({}), setState: async () => {} }) as never;
const rfq = (product: string, terms: string, email: string) => db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, active, confirmed_at, expires_at)
  VALUES ($1,$2,$3,2,'USD','US',$4,$5,'business',5000,true,now() - interval '6 minutes', now() + interval '30 days') RETURNING id`, [email, product, terms, `c-${email}`, `s-${email}`]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
  const sup = async (email: string, company: string, verified: boolean, terms: boolean) => {
    const u = (await db.query(`INSERT INTO users (email, password_hash, is_admin) VALUES ($1,'x',false) RETURNING id`, [email])).rows[0].id;
    const s = (await db.query(`INSERT INTO supplier_accounts (user_id, company, country_code, contact_name, status, terms_version, terms_accepted_at) VALUES ($1,$2,'IN','C',$3,$4,$5) RETURNING id`,
      [u, company, verified ? 'verified' : 'pending', terms ? '2026-12-17' : null, terms ? new Date() : null])).rows[0].id;
    await db.query(`INSERT INTO supplier_catalog_items (supplier_id, sku, title, unit_price, currency_code, moq, lead_days, ships_from) VALUES ($1,'K1','Kraft mailer box 10x8x4',0.62,'USD',1000,14,'IN')`, [s]);
  };
  await sup('v@pack.test', 'Pack India Ltd', true, true);
  await sup('p@pending.test', 'Pending Boxes', false, true); // not verified: never offered
});
afterAll(async () => { await db?.end(); });

describe('RFQ first answer (owner: first options within 20 minutes)', () => {
  it('emails each confirmed RFQ once, with verified catalogue options first, and records the minutes', async () => {
    const a = (await rfq('Kraft mailer boxes', 'kraft mailer box', 'buyer1@co.test')).rows[0].id;
    const b = (await rfq('Titanium turbine blades', 'titanium turbine blade', 'buyer2@co.test')).rows[0].id;
    const r = await rfqFirstAnswers(ctx());
    expect(r).toEqual({ answered: 2, withOptions: 1 });
    const m1 = sent.find((m) => m.to === 'buyer1@co.test');
    expect(m1.subject).toMatch(/^Search update on your RFQ/);
    expect(m1.text).toContain('It is not a quote yet');
    expect(m1.text).toContain('1. Supplier in India, registered with BuySense and checked by us');
    expect(m1.text).not.toMatch(/Pack India|Pending Boxes|0\.62/);
    expect((await db.query(`SELECT options->0->>'supplier' s FROM rfq_first_answers WHERE request_id=$1`, [a])).rows[0].s).toBe('Pack India Ltd'); // kept for our team
    expect(m1.text).toContain('/api/requests/stop?token=s-buyer1@co.test');
    const m2 = sent.find((m) => m.to === 'buyer2@co.test');
    expect(m2.subject).toMatch(/^We're working on your RFQ/);
    const rows = (await db.query(`SELECT request_id, option_count, email_status, minutes::float minutes FROM rfq_first_answers ORDER BY option_count DESC`)).rows;
    expect(rows.map((x) => [x.request_id, x.option_count, x.email_status])).toEqual([[a, 1, 'sent'], [b, 0, 'sent']]);
    expect(rows[0].minutes).toBeGreaterThanOrEqual(5); expect(rows[0].minutes).toBeLessThan(20);
    expect(await rfqFirstAnswers(ctx())).toEqual({ answered: 0, withOptions: 0 }); // once per RFQ
  });

  it('31 Dec: a business buyer never gets a supplier name, link or price; a shopper still gets shops to buy from', () => {
    const o = { supplier: 'Box Co', kind: 'Manufacturer', url: 'https://boxco.example/wholesale', country: 'US', verified: false, unitPrice: 0.8, currency: 'USD', moq: 500, shippingEstimate: 120, note: 'Box Co ships in 7 days' };
    const q = { request_text: 'boxes', quantity: 5000, max_price: 2, currency_code: 'USD', stop_token: 't' };
    const m = composeFirstAnswer(q, [o], env);
    expect(m.text).toContain('We have found 1 possible supplier so far:\n\n1. Manufacturer in United States, not checked by us yet');
    expect(m.text).toContain('We share the details once the order is final and both sides have agreed to our terms.');
    expect(m.text).not.toMatch(/Box Co|boxco|0\.80|partner/i);
    const shop = composeFirstAnswer({ ...q, kind: 'personal' }, [o], env);
    expect(shop.text).toContain('https://boxco.example/wholesale');
    // 23 Dec: an RFQ without a price ceiling reads cleanly
    const nb = composeFirstAnswer({ request_text: 'boxes', quantity: 5000, max_price: null, currency_code: 'USD', stop_token: 't' }, [], env);
    expect(nb.text).toContain('(5000 × "boxes")');
    expect(nb.text).not.toMatch(/up to|null/);
  });

  it('25 Dec: offers collected suppliers only when most of the product words fit their category', async () => {
    const add = (name: string, host: string, cats: string[]) => db.query(`INSERT INTO partner_prospects (kind, name, website, host, categories, discovered_by) VALUES ('manufacturer',$1,$2,$3,$4,'test')`, [name, `https://${host}`, host, cats]);
    await add('Clearflow Water Treatment', 'clearflow.test', ['water treatment']); await add('Steelbottle Works', 'steelbottle.test', ['stainless steel bottles']);
    await rfq('Steel water bottles', 'steel water bottles', 'buyer3@co.test');
    await rfqFirstAnswers(ctx());
    const m = sent.find((x) => x.to === 'buyer3@co.test');
    expect(m.text).toContain('We have found 1 possible supplier'); expect(m.text).not.toMatch(/Clearflow|Steelbottle/);
    expect((await db.query(`SELECT a.options->0->>'supplier' s FROM rfq_first_answers a JOIN shopping_requests r ON r.id=a.request_id WHERE r.email='buyer3@co.test'`)).rows[0].s).toBe('Steelbottle Works');
    expect(matchWords('custom kraft mailer boxes bulk')).toEqual(['kraft', 'mailer', 'box']);
  });

  it('28 Dec: a service request is never answered with product makers', async () => {
    await db.query(`INSERT INTO partner_prospects (kind, name, website, host, categories, discovered_by) VALUES ('manufacturer','Cleaning Powder Works','https://cleanpowder.test','cleanpowder.test',ARRAY['office cleaning powder'],'test')`);
    await rfq('office cleaning', 'office cleaning', 'goods@co.test'); await rfq('office cleaning (service)', 'office cleaning', 'service@co.test');
    await rfqFirstAnswers(ctx());
    expect(sent.find((x) => x.to === 'goods@co.test').text).toContain('We have found 1 possible supplier');
    expect(sent.find((x) => x.to === 'service@co.test').text).toContain("We haven't found a fitting supplier yet");
  });

  it('answers a shopper request from an empty search within the same run, never a plain site request', async () => {
    const ins = (email: string, source: string) => db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, source, active, confirmed_at, expires_at)
      VALUES ($1,'pallet racks','pallet rack',300,'USD',$2,$3,$4,true,now(),now() + interval '30 days')`, [email, `c-${email}`, `s-${email}`, source]);
    await ins('shopper@x.test', 'empty_search'); await ins('other@x.test', 'site');
    const r = await rfqFirstAnswers(ctx());
    expect(r.answered).toBe(1);
    const m = sent.find((x) => x.to === 'shopper@x.test');
    expect(m.subject).toBe('Still looking for "pallet racks"'); // no LLM key in this test: no web options
    expect(m.text).toContain('We keep looking for 30 days');
    expect(m.text).not.toMatch(/RFQ|supplier/);
    expect(sent.some((x) => x.to === 'other@x.test')).toBe(false);
  });
});
