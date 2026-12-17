/** A37 buyer outreach (owner item 6, OK 17 Dec 2026: 25 a day worldwide, no EU). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, outreachStopToken } from '@gacp/db';
import { buyerOutreach, recordBuyerReply, composeBuyerOutreach, buyerFocus, buyerDailyCap, rampHealthProblem } from '../src/handlers/buyer-outreach.js';
import { supplierOutreach } from '../src/handlers/outreach.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = (now: Date) => {
  let state: Record<string, unknown> = {};
  return { db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
    log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never;
};
const add = (host: string, country: string, email: string | null) => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by)
  VALUES ($1,$2,$1,$3,'offices and agencies',$4,$2,'test')`, [host, `https://${host}`, country, email]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false); // no network in tests
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('buyer outreach (T-item6)', () => {
  const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 14, followUpDays: [7], countries: ['US', 'GB'], postalAddress: 'Shashwatek Innovations Pvt Ltd, Lucknow', signature: 'BuySense team' };

  it('settings from the migration: 25 a day, one follow-up, 8 countries, no EU', async () => {
    const v = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0].value;
    expect(v.ramp).toEqual([25]); expect(v.followUpDays).toEqual([7]);
    expect(v.linear).toEqual({ startDate: '2026-12-18', start: 75, perDay: 5, max: 250 }); // owner 17 Dec 17:39 + 17:54 UTC
    expect(v.countries).toEqual(['US', 'CA', 'GB', 'AU', 'NZ', 'IN', 'AE', 'SG']);
    expect(v.countries.some((c: string) => ['DE', 'FR', 'IT', 'ES', 'NL', 'IE'].includes(c))).toBe(false);
  });

  it('email is honest, free for buyers, with opt-out and postal address, and no partner claims', () => {
    const m = composeBuyerOutreach({ name: 'Acme Dental' }, 0, s, env, 'office@acmedental.com');
    expect(m.text).toContain('It costs you nothing');
    expect(m.text).toContain('Within about 20 minutes you get first options');
    expect(m.text).toContain('not yet verified');
    expect(m.text).toContain('India sourcing desk');
    expect(m.text).toContain('https://buysense.online/rfq/new');
    expect(m.text).toContain('Shashwatek Innovations Pvt Ltd, Lucknow');
    expect(m.text).toContain(`t=${outreachStopToken(env, 'office@acmedental.com')}`);
    expect(m.text).not.toMatch(/partner/i);
    expect(composeBuyerOutreach({ name: 'Acme' }, 1, s, env, 'a@acme.com').text).toMatch(/last follow-up/);
  });

  it('channel partners get a partnership note, not the pilot offer (GMV strategy)', () => {
    const m = composeBuyerOutreach({ name: 'Delta Sourcing', audience: 'channel_partner' }, 0, s, env, 'info@delta.com');
    expect(m.subject).toMatch(/^Partnership/);
    expect(m.text).toContain('20-minute call');
    expect(m.text).not.toContain('pilot');
    expect(composeBuyerOutreach({ name: 'Delta', audience: 'channel_partner' }, 1, s, env, 'a@delta.com').subject).toMatch(/^Re: Partnership/);
  });

  it('focus: US every other hour, then GB/CA/AU/AE/SG only, never EU; 7 categories plus channel partners every 4th day', () => {
    const all = ['US', 'CA', 'GB', 'AU', 'NZ', 'IN', 'AE', 'SG', 'DE'];
    const cs = Array.from({ length: 48 }, (_, h) => buyerFocus(new Date(Date.UTC(2026, 11, 17, h)), all).country);
    expect(cs.filter((c) => c === 'US')).toHaveLength(24);
    expect(new Set(cs)).toEqual(new Set(['US', 'GB', 'CA', 'AU', 'AE', 'SG']));
    const days = Array.from({ length: 28 }, (_, d) => buyerFocus(new Date(Date.UTC(2026, 11, d + 1, 10)), all));
    expect(days.filter((f) => f.audience === 'channel_partner')).toHaveLength(7);
    expect(new Set(days.filter((f) => f.audience === 'buyer').map((f) => f.segment)).size).toBe(7);
    for (let h = 0; h < 24; h++) expect(['US', 'GB']).toContain(buyerFocus(new Date(Date.UTC(2026, 11, 17, h)), ['US', 'GB']).country);
  });

  it('owner ramp: 25 before 18 Dec, 75 on 18 Dec, +5 a day, max 250; a held ramp stays put (owner 17 Dec 17:39 UTC)', () => {
    const r = { ...s, linear: { startDate: '2026-12-18', start: 75, perDay: 5, max: 250 } };
    expect(buyerDailyCap(r, new Date('2026-12-17T20:00:00Z'))).toBe(25);
    expect(buyerDailyCap(r, new Date('2026-12-18T06:00:00Z'))).toBe(75);
    expect(buyerDailyCap(r, new Date('2026-12-19T06:00:00Z'))).toBe(80);
    expect(buyerDailyCap(r, new Date('2027-01-17T06:00:00Z'))).toBe(225);
    expect(buyerDailyCap(r, new Date('2027-06-01T06:00:00Z'))).toBe(250);
    expect(buyerDailyCap({ ...r, linear: { ...r.linear, max: 5000 } }, new Date('2028-06-01T06:00:00Z'))).toBe(250); // hard ceiling (owner split)
    expect(buyerDailyCap({ ...r, rampHeld: { at: 'x', cap: 90, reason: 'r' } }, new Date('2027-01-17T06:00:00Z'))).toBe(90);
    const cfg = { maxBounceRate: 0.03, maxComplaintRate: 0.001, minSample: 50, mailboxDailyLimit: 1000, mailboxReserve: 100 };
    expect(rampHealthProblem({ sent: 40, bounces: 10, complaints: 0 }, cfg)).toBeNull(); // too few to judge
    expect(rampHealthProblem({ sent: 1000, bounces: 30, complaints: 1 }, cfg)).toBeNull();
    expect(rampHealthProblem({ sent: 1000, bounces: 31, complaints: 0 }, cfg)).toMatch(/bounce rate 3.1%/);
    expect(rampHealthProblem({ sent: 1000, bounces: 0, complaints: 2 }, cfg)).toMatch(/spam complaints 0.20%/);
  });

  it('sends only to allowed countries, within the cap, and logs separately from supplier outreach', async () => {
    await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[3]}'::jsonb WHERE key='buyer_outreach'`);
    for (let i = 0; i < 4; i++) await add(`office${i}.com`, 'US', `info@office${i}.com`);
    await add('kanzlei.de', 'DE', 'info@kanzlei.de');
    await add('noemail.co.uk', 'GB', null);
    const r = await buyerOutreach(ctx(new Date('2026-12-18T22:30:00Z'))) as any; // last run of the day: whole remaining cap
    expect(r.sent).toBe(3);
    expect(sent.every((m) => m.to !== 'info@kanzlei.de')).toBe(true);
    expect(sent[0].headers?.['List-Unsubscribe'] ?? sent[0].list?.unsubscribe ?? 'x').toBeTruthy();
    const again = await buyerOutreach(ctx(new Date('2026-12-18T22:40:00Z'))) as any;
    expect(again.sent).toBe(0);
    // Supplier cap is not used up by buyer emails.
    const sup = Number((await db.query(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND buyer_prospect_id IS NULL`)).rows[0].n);
    expect(sup).toBe(0);
    const email = (await db.query(`SELECT kind FROM email_log ORDER BY id DESC LIMIT 1`)).rows[0];
    expect(email.kind).toBe('buyer_outreach');
  });

  it('one follow-up after 7 days, none after a reply or a stop', async () => {
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '8 days' WHERE buyer_prospect_id IS NOT NULL`);
    await db.query(`UPDATE system_settings SET value = value || '{"ramp":[10]}'::jsonb WHERE key='buyer_outreach'`);
    const contacted = (await db.query(`SELECT host, contact_email FROM buyer_prospects WHERE status='contacted' ORDER BY host`)).rows;
    expect(contacted.length).toBe(3);
    expect(await recordBuyerReply(db, contacted[0].contact_email, 'Re: tool - please stop')).toBe(true);
    sent.length = 0;
    const r = await buyerOutreach(ctx(new Date('2026-12-26T22:30:00Z'))) as any;
    expect(r.followUps).toBe(2);
    expect(sent.some((m) => m.to === contacted[0].contact_email)).toBe(false);
    expect((await db.query(`SELECT 1 FROM outreach_suppressions WHERE email=$1`, [contacted[0].contact_email])).rowCount).toBe(1);
    // No second follow-up, ever.
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '30 days' WHERE buyer_prospect_id IS NOT NULL`);
    sent.length = 0;
    const r2 = await buyerOutreach(ctx(new Date('2027-01-30T22:30:00Z'))) as any;
    // Only office3 (first emailed in the previous run) is due its single follow-up; the others already had theirs.
    expect(sent.filter((m) => /^Re:/.test(m.subject)).map((m) => m.to)).toEqual(['info@office3.com']);
    const steps = (await db.query(`SELECT buyer_prospect_id, max(step) s FROM outreach_log WHERE direction='out' AND buyer_prospect_id IS NOT NULL GROUP BY 1`)).rows;
    expect(steps.every((x) => x.s <= 1)).toBe(true);
    void r2;
  });

  it('paused means nothing is sent; supplier outreach is unaffected by buyer settings', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":false}'::jsonb WHERE key='buyer_outreach'`);
    expect(await buyerOutreach(ctx(new Date('2027-02-01T22:30:00Z')))).toMatchObject({ skipped: expect.stringContaining('disabled') });
    const r = await supplierOutreach(ctx(new Date('2027-02-01T22:30:00Z'))) as any;
    expect(r.skipped).toBeUndefined();
  });
});

describe('buyer email ramp guard (owner: not marked as spam)', () => {
  it('holds the ramp and tells the owner when bounces pass 3%, and a spam reply counts as a complaint', async () => {
    const actions: any[] = [];
    const c = (now: Date) => ({ ...(ctx(now) as any), ownerAction: async (a: any) => { actions.push(a); return true; } }) as never;
    await db.query(`UPDATE system_settings SET value = (value - 'rampHeld') || '{"enabled":true,"linear":{"startDate":"2026-12-18","start":75,"perDay":5,"max":250}}'::jsonb WHERE key='buyer_outreach'`);
    for (let i = 0; i < 60; i++) {
      const h = `bulk${i}.com`; await add(h, 'US', `info@${h}`);
      const id = (await db.query(`SELECT id FROM buyer_prospects WHERE host=$1`, [h])).rows[0].id;
      await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, subject, status, created_by, to_email, step, sent_at) VALUES ($1,'out','x','sent','A37',$2,0,now() - interval '1 day')`, [id, `info@${h}`]);
      await db.query(`UPDATE buyer_prospects SET status='contacted', last_contacted_at=now() WHERE id=$1`, [id]);
      if (i < 3) await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'bounce') ON CONFLICT DO NOTHING`, [`info@${h}`]);
    }
    expect(await recordBuyerReply(db, 'info@bulk10.com', 'This is SPAM, reported')).toBe(true);
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='info@bulk10.com'`)).rows[0].reason).toBe('complaint');
    await buyerOutreach(c(new Date()));
    const v = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0].value;
    expect(v.rampHeld.reason).toMatch(/bounce rate|spam complaints/);
    expect(actions[0].title).toMatch(/^Buyer email ramp held at \d+ a day/);
  });
});
