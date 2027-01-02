/** D22g (coordinator 23 Dec 2026): supplier emails lead with real open demand in their trade. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { composeOutreach, supplierOutreach } from '../src/handlers/outreach.js';
import { openDemand, demandFor, isRequest, type Demand } from '../src/handlers/supplier-demand.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'C-6 Lohia Path, Lucknow', signature: 'BuySense team' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = (now: Date) => {
  let state: Record<string, unknown> = {};
  return { db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
    log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never;
};

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

const d = (kind: Demand['kind'], item: string, extra: Partial<Demand> = {}): Demand => ({ kind, item, quantity: null, country: 'Tanzania', noticeUrl: null, words: item.split(' '), ...extra });

describe('D22g supplier email wording', () => {
  const p = { name: 'Bagco', host: 'bagco.example', kind: 'manufacturer', categories: ['woven bags'], country_code: 'IN' };
  it('a request says a buyer is asking, with quantity and country, no buyer name, not an order', () => {
    const m = composeOutreach(p, 0, s, env, 'sales@bagco.example', d('asked', 'pp woven cement bags', { quantity: '50,000 pcs' }));
    expect(m.subject).toBe('A buyer in Tanzania is asking for pp woven cement bags now: can you quote?');
    expect(m.text).toContain('has asked for pp woven cement bags** (quantity: 50,000 pcs)');
    expect(m.text).toContain('this email is not an order');
    expect(m.text).toContain('No fee to quote');
    expect(m.text).toContain('Quotes go through BuySense'); expect(m.text).toContain('once the order is final');
    expect(m.text).not.toMatch(/we will order|we'd like to sell/i);
    expect(m.text).toContain('/api/outreach/stop?e=');
  });
  it('a public tender says so and links the notice', () => {
    const m = composeOutreach(p, 0, s, env, 'sales@bagco.example', d('tender', 'cement bags', { noticeUrl: 'https://tenders.example.go.tz/n/1' }));
    expect(m.subject).toBe('A public tender in Tanzania is asking for cement bags: does it fit you?');
    expect(m.text).toContain('You can check the published notice here: https://tenders.example.go.tz/n/1');
    // Owner 29 Dec: the supplier bids itself and we never ask its bid price.
    for (const step of [0, 1, 2]) expect(composeOutreach(p, step, s, env, 'sales@bagco.example', d('tender', 'cement bags')).text).not.toMatch(/your price|can you quote/i);
    expect(m.text).toContain("Please don't send us your bid price");
  });
  it('a buying sign (contract won) is worded as our sourcing, never as a buyer request', () => {
    const m = composeOutreach(p, 0, s, env, 'sales@bagco.example', d('sourcing', 'cement bags'));
    expect(m.subject).toBe("We're sourcing cement bags for Tanzania: can you quote?");
    expect(m.text).toContain('No buyer has asked us for a quote yet');
    expect(m.text).not.toMatch(/is asking|has asked for/);
    expect(composeOutreach(p, 1, s, env, 'x@bagco.example', d('sourcing', 'cement bags')).subject).toBe("Re: We're sourcing cement bags for Tanzania: can you quote?");
  });
  it('no demand keeps the current wholesale email', () => {
    expect(composeOutreach(p, 0, s, env, 'sales@bagco.example').subject).toBe('Wholesale enquiry: your woven bags');
  });
});

describe('D22g open demand and matching', () => {
  it('reads RFQs, open tenders and asked/awarded leads; skips closing, expired, unconfirmed and excluded trades', async () => {
    await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, confirmed_at, quantity) VALUES
      ('b1@x.example','Kraft paper rolls 80 gsm','t',1000,'USD','AE','c1','s1','business', now(), 20),
      ('b2@x.example','Steel pipes','t',1000,'USD','AE','c2','s2','business', NULL, NULL)`);
    await db.query(`INSERT INTO open_tenders (source, external_id, country_code, buyer_name, title, category, closes_at, published_on, notice_url) VALUES
      ('t','a','TZ','Ministry X','Supply of PP woven cement bags', NULL, now() + interval '10 days', '2026-12-20', 'https://t.example/a'),
      ('t','b','TZ','Ministry Y','Refractory bricks', NULL, now() + interval '1 day', '2026-12-20', 'https://t.example/b'),
      ('t','c','TZ','Ministry Z','Hunting rifles', NULL, now() + interval '10 days', '2026-12-20', NULL)`);
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, need_level, need_product, need_seen_on) VALUES
      ('Hotel A','https://hotela.example','hotela.example','MV','hotels','info@hotela.example','https://hotela.example','t','asked','resort linen', current_date),
      ('Builder B','https://builderb.example','builderb.example','KE','construction','info@builderb.example','https://builderb.example','t','awarded','road construction bitumen', current_date),
      ('Old C','https://oldc.example','oldc.example','KE','construction','info@oldc.example','https://oldc.example','t','asked','granite tiles', current_date - 60)`);
    const all = await openDemand(db as never);
    expect(all.map((x) => `${x.kind}:${x.item}`).sort()).toEqual(['asked:resort linen', 'rfq:kraft paper rolls 80 gsm', 'sourcing:road construction bitumen', 'tender:supply of pp woven cement bags']);
    expect(all.find((x) => x.kind === 'rfq')).toMatchObject({ quantity: '20', country: 'United Arab Emirates' });
    expect(all.find((x) => x.kind === 'tender')?.noticeUrl).toBe('https://t.example/a');
    expect(all.filter(isRequest)).toHaveLength(3);
    // Shared product word, ignoring broad words such as "supply" or "equipment".
    expect(demandFor(all, ['paper products'])?.kind).toBe('rfq');
    expect(demandFor(all, ['woven bags', 'packaging'])?.kind).toBe('tender');
    expect(demandFor(all, ['bitumen'])?.kind).toBe('sourcing');
    expect(demandFor(all, ['general supply equipment'])).toBeNull();
    expect(demandFor(all, [])).toBeNull();
  });

  it('A37 sends the demand-led email first, and the rest keep the current email', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"postalAddress":"C-6 Lohia Path, Lucknow"}'::jsonb WHERE key='supplier_outreach'`);
    await db.query(`INSERT INTO partner_prospects (kind, name, website, host, country_code, categories, contact_email, contact_source, discovered_by, created_at) VALUES
      ('manufacturer','Chairco','https://chairco.example','chairco.example','IN','{office chairs}','sales@chairco.example','https://chairco.example','t', now() - interval '2 days'),
      ('manufacturer','Linenco','https://linenco.example','linenco.example','IN','{hotel linen}','sales@linenco.example','https://linenco.example','t', now())`);
    const r: any = await supplierOutreach(ctx(new Date('2026-12-23T10:00:00Z')), { lookUp: false });
    expect(r.ledWithDemand).toBe(1);
    const subjects = sent.map((m) => String(m.subject));
    expect(subjects[0]).toBe('A buyer in Maldives is asking for resort linen now: can you quote?');
    expect(subjects).toContain('Wholesale enquiry: your office chairs');
  });
});
