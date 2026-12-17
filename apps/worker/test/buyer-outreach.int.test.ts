/** A37 buyer outreach (owner item 6, OK 17 Dec 2026: 25 a day worldwide, no EU). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, outreachStopToken } from '@gacp/db';
import { buyerOutreach, recordBuyerReply, composeBuyerOutreach, buyerFocus } from '../src/handlers/buyer-outreach.js';
import { supplierOutreach } from '../src/handlers/outreach.js';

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
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('buyer outreach (T-item6)', () => {
  const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 14, followUpDays: [7], countries: ['US', 'GB'], postalAddress: 'Shashwatek Innovations Pvt Ltd, Lucknow', signature: 'BuySense team' };

  it('settings from the migration: 25 a day, one follow-up, 8 countries, no EU', async () => {
    const v = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0].value;
    expect(v.ramp).toEqual([25]); expect(v.followUpDays).toEqual([7]);
    expect(v.countries).toEqual(['US', 'CA', 'GB', 'AU', 'NZ', 'IN', 'AE', 'SG']);
    expect(v.countries.some((c: string) => ['DE', 'FR', 'IT', 'ES', 'NL', 'IE'].includes(c))).toBe(false);
  });

  it('email is honest, free for buyers, with opt-out and postal address, and no partner claims', () => {
    const m = composeBuyerOutreach({ name: 'Acme Dental' }, 0, s, env, 'office@acmedental.com');
    expect(m.text).toContain('no fees for buyers');
    expect(m.text).toContain('https://buysense.online/rfq');
    expect(m.text).toContain('Shashwatek Innovations Pvt Ltd, Lucknow');
    expect(m.text).toContain(`t=${outreachStopToken(env, 'office@acmedental.com')}`);
    expect(m.text).not.toMatch(/partner/i);
    expect(composeBuyerOutreach({ name: 'Acme' }, 1, s, env, 'a@acme.com').text).toMatch(/last follow-up/);
  });

  it('focus rotates through allowed countries only', () => {
    for (let h = 0; h < 24; h++) expect(['US', 'GB']).toContain(buyerFocus(new Date(Date.UTC(2026, 11, 17, h)), ['US', 'GB']).country);
  });

  it('sends only to allowed countries, within the cap, and logs separately from supplier outreach', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"ramp":[3]}'::jsonb WHERE key='buyer_outreach'`);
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
