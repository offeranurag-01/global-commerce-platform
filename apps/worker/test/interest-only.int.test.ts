// Owner 25 Dec 2026, 6:09-6:12 PM IST: no general emails; real buyer or supplier interest only; 100-150 emails a day in all,
// hand-written and automatic together; each email about that company's own published need.
import { describe, it, expect, beforeAll, afterAll, beforeEach } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';
import { supplierOutreach } from '../src/handlers/outreach.js';
import { interestOnly, interestBounceStopped, setInterestOnlyForTests, INTEREST_ONLY_DEFAULTS } from '../src/handlers/interest-only.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
let sent: Record<string, unknown>[] = [];
const ctx = (now: Date) => {
  let state: Record<string, unknown> = {};
  return { db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
    log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never;
};
const NOW = new Date('2026-12-28T22:50:00Z'); // the day's last sending run takes everything left
const buyer = (host: string, level: 'asked' | 'general', source: string | null = `https://notices.example.test/${host}`) =>
  db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, need_level, need_product, need_quantity, need_source_url, need_seen_on)
    VALUES ($1,$2,$1,'IN','offices and agencies',$3,$2,'test',$4,$5,$6,$7,'2026-12-24') RETURNING id`,
    [host, `https://${host}`, `info@${host}`, level, level === 'asked' ? 'galvanised steel pipes' : null, level === 'asked' ? '400 m' : null, level === 'asked' ? source : null]);
const setRule = (v: Record<string, unknown>) => db.query(`UPDATE system_settings SET value = value || $1::jsonb WHERE key='interest_only'`, [JSON.stringify(v)]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: Record<string, unknown>) => { sent.push(m); return { messageId: `m${Math.random()}` }; }, verify: async () => true }));
});
beforeEach(async () => {
  sent = [];
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[40],"enabled":true,"postalAddress":"C-6 Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
  await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[40],"enabled":true,"postalAddress":"C-6 Lucknow"}'::jsonb WHERE key='supplier_outreach'`);
  setInterestOnlyForTests(null);
});
afterAll(async () => { setInterestOnlyForTests(false); await db?.end(); });

describe('real interest only (owner 25 Dec)', () => {
  it('the migration saves the owner\'s numbers; the stop level is a setting', async () => {
    const io = await interestOnly(db);
    expect(io).toMatchObject({ on: true, totalDaily: 150, buyerDaily: 50, supplierDaily: 25, bounceStop: 0.03, levels: ['asked'] });
    expect(INTEREST_ONLY_DEFAULTS.bounceStop).toBe(0.03);
    expect(interestBounceStopped({ sent: 100, bounces: 3 }, io).stop).toBe(false);
    expect(interestBounceStopped({ sent: 100, bounces: 4 }, io).stop).toBe(true);
    expect(interestBounceStopped({ sent: 10, bounces: 9 }, io).stop).toBe(false);
    await setRule({ bounceStop: 0.02 });
    expect((await interestOnly(db)).bounceStop).toBe(0.02);
  });

  it('buyers: only those that posted a requirement, with the item and where we saw it; no general first emails or follow-ups', async () => {
    for (let i = 0; i < 3; i++) await buyer(`asked${i}.example`, 'asked');
    await buyer('nosource.example', 'asked', null);
    for (let i = 0; i < 3; i++) await buyer(`general${i}.example`, 'general');
    // A general company emailed 8 days ago: its follow-up is due, but stays unsent.
    const old = (await buyer('oldgeneral.example', 'general')).rows[0].id;
    await db.query(`UPDATE buyer_prospects SET status='contacted' WHERE id=$1`, [old]);
    await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, created_by, status, step, subject, body, to_email, sent_at, campaign) VALUES ($1,'out','A37','sent',0,'s','b','info@oldgeneral.example', now() - interval '8 days','ab-items')`, [old]);
    const r = await buyerOutreach(ctx(NOW), { discover: false }) as any;
    const to = sent.map((m) => String(m.to));
    expect(to.sort()).toEqual(['info@asked0.example', 'info@asked1.example', 'info@asked2.example']);
    expect(r.generalFirst).toBe(0);
    expect(r.interestOnly).toMatchObject({ cap: 50, levels: ['asked'], stopped: false });
    const m = sent[0]!;
    expect(String(m.subject)).toContain('galvanised steel pipes');
    expect(String(m.text)).toContain('400 m');
    expect(String(m.text)).toContain('https://notices.example.test/asked');
  });

  it('the daily total counts hand-written emails too, and each stream keeps its own limit', async () => {
    for (let i = 0; i < 6; i++) await buyer(`asked${i}.example`, 'asked');
    await setRule({ totalDaily: 4, buyerDaily: 50 });
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by, status, sent_at) VALUES ('a@hand.example','Re: steel','Hand-written reply about steel pipes.','deal desk','sent', now())`);
    await buyerOutreach(ctx(NOW), { discover: false });
    expect(sent).toHaveLength(3);
    sent = [];
    await setRule({ totalDaily: 150, buyerDaily: 4 });
    await buyerOutreach(ctx(NOW), { discover: false });
    expect(sent).toHaveLength(1); // 3 already today, buyer limit 4
  });

  it('buyers: the bounce stop holds the stream for the day', async () => {
    for (let i = 0; i < 20; i++) {
      const id = (await buyer(`past${i}.example`, 'asked')).rows[0].id;
      await db.query(`UPDATE buyer_prospects SET status='contacted' WHERE id=$1`, [id]);
      await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, created_by, status, step, subject, body, to_email, sent_at, campaign) VALUES ($1,'out','A37','sent',1,'s','b',$2, now() - interval '1 day','asked')`, [id, `info@past${i}.example`]);
      if (i < 1) await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'bounce')`, [`info@past${i}.example`]);
    }
    await buyer('fresh.example', 'asked');
    await setRule({ bounceStop: 0.03 });
    // 1 bounce in 20 sent = 5%, above the 3% stop: nothing goes out today.
    let r = await buyerOutreach(ctx(NOW), { discover: false }) as any;
    expect(sent).toHaveLength(0);
    expect(r.interestOnly).toMatchObject({ stopped: true, bounceRate: 5 });
    // At a 6% stop the same history sends again.
    await setRule({ bounceStop: 0.06 });
    r = await buyerOutreach(ctx(NOW), { discover: false }) as any;
    expect(sent.map((m) => m.to)).toEqual(['info@fresh.example']);
  });

  it('point 5 (owner, 30 Dec): both streams stop while ALL emails of the last 7 days bounced above the stop level', async () => {
    // 20 clean emails to buyers that asked, plus 10 to general companies of which 2 bounced: the asked stream alone is at 0%,
    // all emails together at 2 / 30 = 6.7%, above 3%.
    for (let i = 0; i < 30; i++) {
      const id = (await buyer(`old${i}.example`, i < 20 ? 'asked' : 'general')).rows[0].id;
      await db.query(`UPDATE buyer_prospects SET status='contacted' WHERE id=$1`, [id]);
      await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, created_by, status, step, subject, body, to_email, sent_at, campaign) VALUES ($1,'out','A37','sent',1,'s','b',$2, now() - interval '2 days', $3)`, [id, `info@old${i}.example`, i < 20 ? 'asked' : 'general']);
      if (i >= 28) await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ($1,'bounce')`, [`info@old${i}.example`]);
    }
    await buyer('fresh.example', 'asked');
    await setRule({ bounceStop: 0.03 });
    const b = await buyerOutreach(ctx(NOW), { discover: false }) as any;
    expect(sent).toHaveLength(0);
    expect(b.interestOnly).toMatchObject({ stopped: true, bounceRate: 0, allBounceRate: 6.7 });
    const s = await supplierOutreach(ctx(NOW), { lookUp: false }) as any;
    expect(sent).toHaveLength(0);
    expect(s.interestOnly).toMatchObject({ stopped: true, allBounceRate: 6.7 });
    // Under a 7% stop the same history lets the asked buyer through.
    await setRule({ bounceStop: 0.07 });
    await buyerOutreach(ctx(NOW), { discover: false });
    expect(sent.map((m) => m.to)).toEqual(['info@fresh.example']);
  });

  it('suppliers: only for a real buyer request; general invitations wait; request emails are logged as such', async () => {
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, need_level, need_product, need_quantity, need_seen_on, status)
      VALUES ('Resort','https://resort.example','resort.example','MV','hotels','info@resort.example','https://resort.example','test','asked','resort linen','2,000 sets', now()::date, 'contacted')`);
    await db.query(`INSERT INTO partner_prospects (kind, name, website, host, country_code, categories, contact_email, contact_source, discovered_by) VALUES
      ('manufacturer','Linenco','https://linenco.example','linenco.example','IN','{hotel linen}','sales@linenco.example','https://linenco.example','t'),
      ('manufacturer','Chairco','https://chairco.example','chairco.example','IN','{office chairs}','sales@chairco.example','https://chairco.example','t')`);
    const r = await supplierOutreach(ctx(NOW), { lookUp: false }) as any;
    expect(sent.map((m) => m.to)).toEqual(['sales@linenco.example']);
    expect(String(sent[0]!.subject)).toContain('resort linen');
    expect(String(sent[0]!.text)).toContain('2,000 sets');
    expect(r.interestOnly).toMatchObject({ cap: 25, stopped: false });
    expect((await db.query(`SELECT campaign FROM outreach_log WHERE to_email='sales@linenco.example'`)).rows[0].campaign).toBe('request');
  });

  it('switched off, nothing changes', async () => {
    setInterestOnlyForTests(false);
    await buyer('general0.example', 'general');
    const r = await buyerOutreach(ctx(NOW), { discover: false }) as any;
    expect(r.interestOnly).toBeUndefined();
  });
});
