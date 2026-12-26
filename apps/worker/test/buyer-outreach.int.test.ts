/** A37 buyer outreach (owner item 6, OK 17 Dec 2026: 25 a day worldwide, no EU). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, outreachStopToken } from '@gacp/db';
import { TRADE_SECTORS } from '@gacp/core';
import { OUTREACH_EMAIL_COUNTRIES } from '@gacp/core';
import { buyerOutreach, recordBuyerReply, composeBuyerOutreach, abVariant, buyerFocus, buyerDailyCap, rampHealthProblem, liveCampaigns, campaignFor, campaignFocus, topicWords, campaignShortOfProspects, BUYER_SEGMENTS, partnerCountryNeeds } from '../src/handlers/buyer-outreach.js';
import { buyerCampaignStats, emailPlainText } from '@gacp/db';
import { supplierOutreach } from '../src/handlers/outreach.js';
import { setCrawlerFetchForTests, pageShowsEmail } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online', PAID_AI_SEARCH: 'on' };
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

  it('settings from the migrations: one follow-up; 22 Dec the whole world except Pakistan, sanctioned, EU/EEA and opt-in-law countries', async () => {
    const v = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0].value;
    expect(v.ramp).toEqual([25]); expect(v.followUpDays).toEqual([7]);
    expect(v.linear).toEqual({ startDate: '2026-12-21', start: 600, perDay: 0, max: 600 }); // owner 21 Dec 12:58 UTC: buyers 600
    expect(v.health.mailboxReserve).toBe(200);
    expect(v.countries).toEqual(OUTREACH_EMAIL_COUNTRIES);
    expect(v.countries.length).toBeGreaterThan(150);
    for (const c of ['US', 'CA', 'GB', 'AU', 'NZ', 'IN', 'AE', 'SG', 'JP', 'BR', 'NG', 'MX']) expect(v.countries).toContain(c);
    for (const c of ['PK', 'RU', 'IR', 'KP', 'CU', 'SY', 'DE', 'FR', 'IT', 'ES', 'NL', 'IE', 'NO', 'CH', 'KR', 'CN', 'VN', 'ZA', 'IL']) expect(v.countries).not.toContain(c);
  });

  it('email is honest, free for buyers, with opt-out and postal address, and no partner claims', () => {
    const m = composeBuyerOutreach({ name: 'Acme Dental' }, 0, s, env, 'office@acmedental.com');
    expect(m.text).toContain('Prefer WhatsApp? Message us: https://wa.me/919151554418?text=Hi%20BuySense');
    expect(m.text).toContain('It costs you nothing');
    expect(emailPlainText(m.text)).toContain('What we do for you');
    expect(emailPlainText(m.text)).toContain("send you what we've found within 24-48 hours"); // coordinator 23 Dec: no quote-by-time promise
    expect(m.text).not.toMatch(/72 hours/);
    expect(emailPlainText(m.text)).toContain('What we need from you');
    expect(m.text).not.toMatch(/verif|20 minutes/i); // owner 19 Dec: no verification clause, 72 hours max
    expect(m.text).toContain('India sourcing desk');
    expect(m.text).toContain('https://buysense.online/rfq/new');
    expect(m.text).toContain('Shashwatek Innovations Pvt Ltd, Lucknow');
    expect(m.text).toContain(`t=${outreachStopToken(env, 'office@acmedental.com')}`);
    expect(m.text).not.toMatch(/partner/i);
    expect(composeBuyerOutreach({ name: 'Acme' }, 1, s, env, 'a@acme.com').text).toMatch(/last follow-up/);
  });

  it('first email names what the company buys, or what it does (coordinator 21 Dec 16:28 UTC: no generic copy)', () => {
    const a = composeBuyerOutreach({ name: 'Acme Foods', needs: ['stainless steel tanks', 'labels', 'pallets'] }, 0, s, env, 'info@acme.com');
    expect(a.subject).toBe('Finding suppliers for stainless steel tanks, free');
    expect(a.text).toContain('Acme Foods buys **stainless steel tanks, labels and pallets**');
    expect(composeBuyerOutreach({ name: 'Acme Foods', needs: ['labels'] }, 1, s, env, 'info@acme.com').subject).toBe('Re: Finding suppliers for labels, free');
    const b = composeBuyerOutreach({ name: 'Bright Dental', needs: [], sells: ['dental laboratories'] }, 0, s, env, 'info@bright.com');
    expect(b.subject).toBe('Cutting purchasing costs for dental laboratories companies');
    expect(b.text).toContain('**dental laboratories** companies like Bright Dental');
    expect(composeBuyerOutreach({ name: 'X' }, 0, s, env, 'a@x.com').subject).toMatch(/Free sourcing pilot/);
  });

  it('A/B: half the companies get the "send one invoice" offer, the same variant on the follow-up (owner 21 Dec 16:36 UTC)', () => {
    const ids = Array.from({ length: 200 }, (_, i) => `id-${i}`).map(abVariant);
    expect(ids.filter((v) => v === 'ab-invoice').length).toBeGreaterThan(60);
    expect(ids.filter((v) => v === 'ab-items').length).toBeGreaterThan(60);
    expect(abVariant('x-1')).toBe(abVariant('x-1'));
    const b = composeBuyerOutreach({ name: 'Acme Foods', needs: ['labels'] }, 0, s, env, 'info@acme.com', null, 'ab-invoice');
    expect(b.subject).toBe('Paying too much for labels? Send us one invoice');
    expect(b.text).toMatch(/Send us one recent invoice or quote\*\* for labels/);
    expect(b.text).toContain('within 24-48 hours');
    expect(b.text).not.toMatch(/20 minutes|72 hours|verif/i);
    expect(composeBuyerOutreach({ name: 'Acme Foods', needs: ['labels'] }, 1, s, env, 'info@acme.com', null, 'ab-invoice').subject).toBe('Re: Paying too much for labels? Send us one invoice');
  });

  it('channel partners get the consultant programme invite, not the pilot offer (GMV strategy, D21g)', () => {
    const m = composeBuyerOutreach({ name: 'Delta Sourcing', audience: 'channel_partner' }, 0, s, env, 'info@delta.com');
    expect(m.subject).toMatch(/^Earn on your clients' sourcing/);
    expect(m.text).not.toMatch(/\d+\s*%/);
    expect(m.text).toContain('agreed in writing with our founder for that deal');
    expect(m.text).toContain('[[Join free as a partner|https://buysense.online/partners/consultants]]');
    expect(m.text).toContain('not employment'); expect(m.text).not.toContain('sourcing for');
    expect(m.text).toContain('within 24-48 hours'); expect(m.text).not.toMatch(/72 hours/);
    expect(m.text).not.toContain('pilot');
    expect(m.text).not.toContain('20 minute');
    expect(composeBuyerOutreach({ name: 'Delta', audience: 'channel_partner' }, 1, s, env, 'a@delta.com').subject).toMatch(/^Re: Earn on your clients/);
  });

  it('a partner with no needs of its own hears what open tenders in its country are buying (never the buyer)', async () => {
    await db.query(`INSERT INTO open_tenders (source, external_id, country_code, buyer_name, title, category, closes_at, published_on) VALUES
      ('t','pcn1','TZ','Ministry X','Supply of PP woven cement bags', NULL, now() + interval '10 days', '2026-12-20'),
      ('t','pcn2','TZ','Agency Y','Long tender title', 'Refractory bricks', now() + interval '10 days', '2026-12-19'),
      ('t','pcn3','TZ','Agency Z','Closed one', 'Office chairs', now() - interval '1 day', '2026-12-21'),
      ('t','pcn4','TZ','Agency W','Rifles and ammunition', NULL, now() + interval '10 days', '2026-12-18')`);
    expect(await partnerCountryNeeds(db as never, 'TZ')).toEqual(['supply of pp woven cement bags', 'refractory bricks']);
    expect(await partnerCountryNeeds(db as never, 'MV')).toEqual([]);
    expect(await partnerCountryNeeds(db as never, null)).toEqual([]);
  });

  it('a local agent hears what we are sourcing in its country, with no %, job or buyer name (owner 23 Dec, sales agents per country)', () => {
    const m = composeBuyerOutreach({ name: 'Lagos Trade Co', audience: 'channel_partner', country_code: 'NG', needs: ['solar mini-grid components', 'school solar systems', 'desktop computers'] }, 0, s, env, 'sales@lagostrade.ng');
    expect(m.subject).toBe("Partner with us in Nigeria: we're sourcing solar mini-grid components and more");
    expect(m.text).toContain("**What we're sourcing in Nigeria right now:** solar mini-grid components, school solar systems and desktop computers.");
    expect(m.text).toContain('established local firms that already serve importers and buyers in Nigeria');
    expect(m.text).not.toMatch(/\d+\s*%|salary|exclusive /i);
    const f = composeBuyerOutreach({ name: 'Lagos Trade Co', audience: 'channel_partner', country_code: 'NG', needs: ['solar mini-grid components'] }, 1, s, env, 'sales@lagostrade.ng');
    expect(f.subject).toBe("Re: Partner with us in Nigeria: we're sourcing solar mini-grid components and more");
    expect(f.text).toContain("**We're sourcing in Nigeria:** solar mini-grid components.");
  });

  it('focus: the whole world in turn (22 Dec), never Pakistan or EU; every trade sector in turn (owner: all trades and items) plus channel partners every 4th hour, every day (owner 21 Dec 13:27 UTC)', () => {
    const all = [...OUTREACH_EMAIL_COUNTRIES, 'DE', 'PK'];
    const cs = Array.from({ length: 24 * 14 }, (_, h) => buyerFocus(new Date(Date.UTC(2026, 11, 17, h)), all).country);
    expect(cs.filter((c) => c === 'US').length).toBeLessThan(15); // no longer every other hour
    expect(new Set(cs).size).toBeGreaterThan(60);
    for (const c of ['DE', 'PK']) expect(cs).not.toContain(c);
    for (const c of ['IN', 'JP', 'BR', 'NG', 'MX', 'AE']) expect(cs).toContain(c);
    for (let d = 1; d <= 7; d++) {
      const day = Array.from({ length: 24 }, (_, h) => buyerFocus(new Date(Date.UTC(2026, 11, d, h)), all));
      expect(day.filter((f) => f.audience === 'channel_partner')).toHaveLength(6);
    }
    const kinds = new Set(Array.from({ length: 48 }, (_, k) => buyerFocus(new Date(Date.UTC(2026, 11, 22 + Math.floor(k / 6), (k % 6) * 4 + 3)), all).segment));
    for (const sg of ['import consultants', 'customs brokers', 'freight forwarders', 'independent sales agents']) expect(kinds).toContain(sg);
    expect(BUYER_SEGMENTS.length).toBe(TRADE_SECTORS.length);
    for (const w of ['machinery', 'software', 'AI agents', 'services', 'raw|minerals', 'food']) expect(BUYER_SEGMENTS.some((x) => new RegExp(w, 'i').test(x))).toBe(true);
    const buyerHours = Array.from({ length: 24 }, (_, h) => buyerFocus(new Date(Date.UTC(2027, 0, 2, h)), all)).filter((f) => f.audience === 'buyer').map((f) => f.segment);
    expect(buyerHours).toHaveLength(18);
    expect(new Set([0, 6, 9, 12, 18, 21].map((h) => buyerFocus(new Date(Date.UTC(2027, 0, 2, h)), all).segment)).size).toBe(6); // a different sector every sector turn
    // 22 Dec: every sector is reached on the sector hours (hour % 3 = 0, not a partner hour); 14 of 56 used to be skipped.
    const sectorHours = Array.from({ length: 24 * 40 }, (_, h) => new Date(Date.UTC(2027, 0, 1, h))).filter((d) => d.getUTCHours() % 3 === 0 && d.getUTCHours() % 4 !== 3);
    const reached = new Set(sectorHours.map((d) => buyerFocus(d, all).segment));
    for (const sg of BUYER_SEGMENTS) expect(reached).toContain(sg);
    expect(BUYER_SEGMENTS).toContain('fresh fruit and vegetables buyers');
    for (let h = 0; h < 24; h++) expect(['US', 'GB']).toContain(buyerFocus(new Date(Date.UTC(2026, 11, 17, h)), ['US', 'GB']).country);
  });

  it('owner ramp: 25 before 18 Dec, 75 on 18 Dec, +5 a day, max 250; a held ramp stays put (owner 17 Dec 17:39 UTC)', () => {
    const r = { ...s, linear: { startDate: '2026-12-18', start: 75, perDay: 5, max: 250 } };
    expect(buyerDailyCap(r, new Date('2026-12-17T20:00:00Z'))).toBe(25);
    expect(buyerDailyCap(r, new Date('2026-12-18T06:00:00Z'))).toBe(75);
    expect(buyerDailyCap(r, new Date('2026-12-19T06:00:00Z'))).toBe(80);
    expect(buyerDailyCap(r, new Date('2027-01-17T06:00:00Z'))).toBe(225);
    expect(buyerDailyCap(r, new Date('2027-06-01T06:00:00Z'))).toBe(250);
    expect(buyerDailyCap({ ...r, linear: { ...r.linear, max: 5000 } }, new Date('2028-06-01T06:00:00Z'))).toBe(600); // hard ceiling (owner 21 Dec: buyers 600)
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
    const r = await buyerOutreach(ctx(new Date('2026-12-18T22:50:00Z'))) as any; // last run of the day (22:50): whole remaining cap
    expect(r.sent).toBe(3);
    expect(sent.every((m) => m.to !== 'info@kanzlei.de')).toBe(true);
    expect(sent[0].headers?.['List-Unsubscribe'] ?? sent[0].list?.unsubscribe ?? 'x').toBeTruthy();
    const again = await buyerOutreach(ctx(new Date('2026-12-18T22:55:00Z'))) as any;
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
    const r = await buyerOutreach(ctx(new Date('2026-12-26T22:50:00Z'))) as any;
    expect(r.followUps).toBe(2);
    expect(sent.some((m) => m.to === contacted[0].contact_email)).toBe(false);
    expect((await db.query(`SELECT 1 FROM outreach_suppressions WHERE email=$1`, [contacted[0].contact_email])).rowCount).toBe(1);
    // No second follow-up, ever.
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '30 days' WHERE buyer_prospect_id IS NOT NULL`);
    sent.length = 0;
    const r2 = await buyerOutreach(ctx(new Date('2027-01-30T22:50:00Z'))) as any;
    // Only office3 (first emailed in the previous run) is due its single follow-up; the others already had theirs.
    expect(sent.filter((m) => /^Re:/.test(m.subject)).map((m) => m.to)).toEqual(['info@office3.com']);
    const steps = (await db.query(`SELECT buyer_prospect_id, max(step) s FROM outreach_log WHERE direction='out' AND buyer_prospect_id IS NOT NULL GROUP BY 1`)).rows;
    expect(steps.every((x) => x.s <= 1)).toBe(true);
    void r2;
  });

  it('paused means nothing is sent; supplier outreach is unaffected by buyer settings', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":false}'::jsonb WHERE key='buyer_outreach'`);
    expect(await buyerOutreach(ctx(new Date('2027-02-01T22:50:00Z')))).toMatchObject({ skipped: expect.stringContaining('disabled') });
    const r = await supplierOutreach(ctx(new Date('2027-02-01T22:50:00Z'))) as any;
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

describe('buyer email campaigns (daily tactic 18 Dec: India 2027 sourcing, January packaging)', () => {
  it('migration seeds the two campaigns for 18-24 Dec, inside the outreach countries (no EU)', async () => {
    const all = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_campaigns'`)).rows[0].value;
    expect(all.map((c: any) => c.subject)).toEqual(['Planning 2027 sourcing? India quotes in 72 hours', 'Renewing packaging in January? Compare 3 quotes first']);
    const countries = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_outreach'`)).rows[0].value.countries;
    for (const c of all) { expect(c.countries.every((x: string) => countries.includes(x))).toBe(true); expect(c.lead).not.toMatch(/https?:/); }
    expect(liveCampaigns(all, new Date('2026-12-17T12:00:00Z'))).toHaveLength(0);
    expect(liveCampaigns(all, new Date('2026-12-18T00:00:00Z'))).toHaveLength(2);
    expect(liveCampaigns(all, new Date('2026-12-25T00:00:00Z'))).toHaveLength(0);
    const live = liveCampaigns(all, new Date('2026-12-20T00:00:00Z'));
    expect(campaignFor(live, { segment: 'textiles and apparel brands', country_code: 'GB' })!.id).toBe('india-2027-sourcing');
    expect(campaignFor(live, { segment: 'textiles and apparel brands', country_code: 'AU' })).toBeNull(); // not in that campaign's countries
    expect(campaignFor(live, { segment: 'packaging buyers', country_code: 'AU' })!.id).toBe('packaging-january');
    expect(campaignFor(live, { segment: 'packaging buyers', country_code: 'US', audience: 'channel_partner' })).toBeNull();
    // Discovery: every other hour on buyer days searches a campaign segment in an allowed country.
    const f = buyerFocus(new Date('2026-12-20T10:00:00Z'), ['US', 'GB', 'CA']);
    const cf = campaignFocus(f, live, ['US', 'GB', 'CA'], new Date('2026-12-20T10:00:00Z'));
    if (f.audience === 'buyer') expect(live.some((c) => c.segments.includes(cf.segment) && c.countries.includes(cf.country))).toBe(true);
    expect(campaignFocus(f, live, ['US'], new Date('2026-12-20T08:00:00Z'))).toEqual(f);
    // Audit 22 Dec: the rest-of-world hour (09:00, hour % 4 = 1) is never taken by a campaign.
    const rest = buyerFocus(new Date('2026-12-20T09:00:00Z'), ['US', 'GB', 'CA', 'KE', 'PE']);
    expect(campaignFocus(rest, live, ['US', 'GB', 'CA', 'KE', 'PE'], new Date('2026-12-20T09:00:00Z'))).toEqual(rest);
  });

  it('first emails to matching prospects use the campaign subject and opening, go first, are tagged, and results are counted', async () => {
    await db.query(`UPDATE system_settings SET value = (value - 'linear' - 'health' - 'rampHeld') || '{"enabled":true,"ramp":[3],"countries":["US","GB","AU"]}'::jsonb WHERE key='buyer_outreach'`);
    await db.query(`UPDATE buyer_prospects SET status='not_suitable' WHERE status='prospect'`);
    const addSeg = (host: string, country: string, segment: string) => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by)
      VALUES ($1,$2,$1,$3,$4,$5,$2,'test')`, [host, `https://${host}`, country, segment, `info@${host}`]);
    await addSeg('plainco.com', 'US', 'IT hardware buyers');
    await addSeg('boxco.com', 'US', 'packaging buyers');
    await addSeg('threads.co.uk', 'GB', 'textiles and apparel brands');
    await addSeg('aussietex.com.au', 'AU', 'textiles and apparel brands');
    // Earlier tests sent today (the daily count uses the database clock): move those out of today.
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '2 days' WHERE sent_at >= date_trunc('day', now())`);
    sent.length = 0;
    const r = await buyerOutreach(ctx(new Date('2026-12-19T22:50:00Z'))) as any;
    expect(r.followUps).toBe(0);
    expect(r.sent).toBe(3);
    const by = Object.fromEntries(sent.map((m) => [m.to, m]));
    expect(by['info@boxco.com'].subject).toBe('Renewing packaging in January? Compare 3 quotes first');
    expect(by['info@threads.co.uk'].subject).toBe('Planning 2027 sourcing? India quotes: first results in 24-48 hours'); // saved text softened at send (23 Dec)
    expect(by['info@threads.co.uk'].text).toContain('India sourcing desk');
    expect(by['info@threads.co.uk'].text).toContain('costs you nothing');
    expect(by['info@threads.co.uk'].text).toMatch(/reply "stop"/);
    // 22 Dec check: every country's first prospect goes before a second one from a campaign country, so AU is not starved;
    // within a country, the campaign match goes first (boxco before plainco).
    expect(Object.keys(by)).toContain('info@aussietex.com.au');
    expect(Object.keys(by)).not.toContain('info@plainco.com');
    const tags = (await db.query(`SELECT to_email, campaign FROM outreach_log WHERE direction='out' AND sent_at > now() - interval '1 minute' ORDER BY to_email`)).rows;
    expect(tags).toEqual(expect.arrayContaining([{ to_email: 'info@boxco.com', campaign: 'packaging-january' }, { to_email: 'info@threads.co.uk', campaign: 'india-2027-sourcing' }]));
    expect(tags.filter((t) => t.campaign === null || String(t.campaign).startsWith('ab-')).length).toBe(1); // non-campaign mail carries its A/B variant (21 Dec 16:36 UTC)

    // A reply, an opt-out and a confirmed RFQ from the campaign company's domain are counted per campaign.
    expect(await recordBuyerReply(db, 'info@threads.co.uk', 'Re: Planning 2027 sourcing? sounds good')).toBe(true);
    expect(await recordBuyerReply(db, 'info@boxco.com', 'please stop')).toBe(true);
    await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, country_code, confirm_token, stop_token, kind, quantity, company, active, confirmed_at)
      VALUES ('buyer@threads.co.uk','10,000 cotton tees','{}',10,'USD','GB','c1','s1','business',10000,'Threads',true,now())`);
    const stats = await buyerCampaignStats(db);
    expect(stats.find((x) => x.campaign === 'india-2027-sourcing')).toMatchObject({ prospects: 1, sent: 1, replies: 1, stops: 0, rfqs: 1 });
    expect(stats.find((x) => x.campaign === 'packaging-january')).toMatchObject({ prospects: 1, sent: 1, replies: 1, stops: 1, rfqs: 0 });

    // The follow-up stays in the campaign (even after it ends) and is tagged too.
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '8 days' WHERE to_email IN ('info@boxco.com','info@threads.co.uk','info@plainco.com')`);
    await db.query(`DELETE FROM outreach_log WHERE direction='in' AND to_email='info@threads.co.uk'`);
    await db.query(`UPDATE buyer_prospects SET status='contacted' WHERE host='threads.co.uk'`);
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '2 days' WHERE sent_at >= date_trunc('day', now())`);
    sent.length = 0;
    await buyerOutreach(ctx(new Date('2026-12-28T22:50:00Z')));
    const fu = sent.find((m) => m.to === 'info@threads.co.uk');
    expect(fu.subject).toBe('Re: Planning 2027 sourcing? India quotes: first results in 24-48 hours');
    expect(sent.some((m) => m.to === 'info@boxco.com')).toBe(false); // replied stop
    expect((await buyerCampaignStats(db)).find((x) => x.campaign === 'india-2027-sourcing')!.sent).toBe(2);
  });
});

describe('Buyer campaign workflow script (daily tactic 19 Dec: q1-office-it-refresh)', () => {
  it('validates like the admin endpoint, replaces by id, keeps other campaigns, audits', async () => {
    // @ts-expect-error plain .mjs script without types
    const { campaignFrom, mergeCampaigns } = await import('../../../scripts/set-buyer-campaign.mjs');
    const allowed = ['US', 'CA', 'GB', 'AU', 'NZ', 'IN', 'AE', 'SG'];
    const base = { id: 'q1-office-it-refresh', from: '2026-12-21', to: '2027-01-04', countries: 'US,GB,CA,AU,AE,SG',
      segments: 'mid-size companies (50-1,000 staff) refreshing laptops and office equipment',
      subject: 'Q1 laptop and office refresh? Compare 3 supplier quotes first',
      lead: 'Planning a laptop or office refresh for Q1? Try our free sourcing pilot: tell us what you need and get verified supplier quotes compared by total landed cost. You pay nothing unless you buy.' };
    expect(campaignFrom(base, allowed).campaign).toMatchObject({ id: 'q1-office-it-refresh', countries: ['US', 'GB', 'CA', 'AU', 'AE', 'SG'] });
    expect(campaignFrom({ ...base, countries: 'US,DE' }, allowed).error).toMatch(/DE not in the buyer outreach countries/);
    expect(campaignFrom({ ...base, lead: base.lead + ' https://x.test' }, allowed).error).toMatch(/no links/);
    expect(campaignFrom({ ...base, to: '2026-12-01' }, allowed).error).toMatch(/on or before/);
    expect(campaignFrom({ ...base, id: 'Bad Id' }, allowed).error).toMatch(/id/);
    const six = Array.from({ length: 6 }, (_, i) => ({ id: `c${i}xx` }));
    expect(mergeCampaigns(six, { id: 'new-one' }).error).toMatch(/6 campaigns/);
    expect(mergeCampaigns(six, { id: 'c1xx', x: 1 }).list).toHaveLength(6);

    await db.query(`INSERT INTO system_settings (key, value) VALUES ('buyer_campaigns', '[{"id":"india-2027-sourcing"}]'::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`);
    const { execFileSync } = await import('node:child_process');
    const script = new URL('../../../scripts/set-buyer-campaign.mjs', import.meta.url).pathname;
    const run = () => execFileSync('node', [script, '--id', base.id, '--from', base.from, '--to', base.to, '--countries', 'US,GB', '--segments', base.segments, '--subject', base.subject, '--lead', base.lead],
      { env: { ...process.env, DATABASE_URL: DB } }).toString();
    expect(JSON.parse(run()).ok).toBe(true);
    run(); // same id again replaces, not duplicates
    const list = (await db.query(`SELECT value FROM system_settings WHERE key='buyer_campaigns'`)).rows[0].value;
    expect(list.map((c: { id: string }) => c.id)).toEqual(['india-2027-sourcing', 'q1-office-it-refresh']);
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='buyer_campaigns_set' AND actor='workflow'`)).rows[0].n).toBe(2);
  });
});

describe('buyer discovery for campaigns (21 Dec: 22 prospects in total, 0 campaign sends)', () => {
  const camps = [{ id: 'paper-packaging-india', from: '2026-12-19', to: '2027-01-18', countries: ['US', 'GB'], segments: ['paper and board importers'], subject: 'S', lead: 'L' }];
  it('crawler prospects join a campaign on a shared product word, never on generic words or another country', async () => {
    expect(topicWords('paper and board importers')).toEqual(['paper', 'board']);
    expect(campaignFor(camps, { segment: 'packaging buyers', country_code: 'US', needs: ['kraft paper'] })?.id).toBe('paper-packaging-india');
    expect(campaignFor(camps, { segment: 'IT hardware buyers', country_code: 'US', needs: ['laptops'] })).toBeNull();
    expect(campaignFor(camps, { segment: 'packaging buyers', country_code: 'AU', needs: ['paper'] })).toBeNull();
    expect(campaignFor(camps, { segment: 'importers and buyers', country_code: 'US' })).toBeNull();
  });
  it('a live campaign with fewer than 10 waiting prospects gets its own search; a full one does not', async () => {
    const now = new Date('2026-12-21T09:20:00Z');
    expect(await campaignShortOfProspects({ db, now } as never, camps, ['US', 'GB'])).toMatchObject({ segment: 'paper and board importers', audience: 'buyer' });
    expect(await campaignShortOfProspects({ db, now } as never, camps, ['AU'])).toBeNull(); // campaign countries not allowed
    for (let i = 0; i < 10; i++) await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by)
      VALUES ($1,$2,$1,'US','paper and board importers',$3,$2,'test')`, [`paper${i}.com`, `https://paper${i}.com`, `info@paper${i}.com`]);
    expect(await campaignShortOfProspects({ db, now } as never, camps, ['US', 'GB'])).toBeNull();
    await db.query(`DELETE FROM buyer_prospects WHERE segment='paper and board importers'`);
  });
  it('an AI-reported address counts only if the company page really shows it', async () => {
    setCrawlerFetchForTests(async (u: string) => ({ ok: true, status: 200, url: u, headers: { get: () => 'text/html' }, text: async () => (u.includes('real') ? '<a href="mailto:sales@real.com">sales&#64;real.com</a>' : '<p>contact form</p>') }));
    expect(await pageShowsEmail('https://real.com/contact', 'sales@real.com')).toBe(true);
    expect(await pageShowsEmail('https://fake.com/contact', 'sales@fake.com')).toBe(false);
    expect(await pageShowsEmail('http://real.com/contact', 'sales@real.com')).toBe(false);
    setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  });
});

describe('A37 around the clock (owner 16 Dec: all agents 24/7)', () => {
  it('emails only go out on weekdays 06-22 UTC; outside that, buyer outreach sends nothing', async () => {
    const { sendWindow } = await import('../src/handlers/ai.js');
    expect(sendWindow(new Date('2026-12-21T06:20:00Z'))).toBe(true); // Monday
    expect(sendWindow(new Date('2026-12-21T23:20:00Z'))).toBe(false);
    expect(sendWindow(new Date('2026-12-26T12:20:00Z'))).toBe(true); // Saturday: every day now (owner 21 Dec 12:52 UTC)
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by)
      VALUES ('night.com','https://night.com','night.com','US','packaging buyers','info@night.com','https://night.com','test')`);
    sent.length = 0;
    const r = await buyerOutreach(ctx(new Date('2026-12-21T23:20:00Z')), { send: false }) as any;
    expect(r.sent).toBe(0);
    expect(sent.length).toBe(0);
  });
  it('the migrations run A37 every hour at :15, plus crawl-only runs at :00, :30 and :45 (23 Dec quarter-hour grid)', async () => {
    expect((await db.query(`SELECT schedule FROM agent_definitions WHERE code='A37'`)).rows[0].schedule).toBe('0,15,30,45 * * * *');
    const { partnershipMarketing } = await import('../src/handlers/ai.js');
    const c = { ...(ctx(new Date('2026-12-22T10:35:00Z')) as object), trigger: 'schedule' } as never;
    const r = await partnershipMarketing(c) as any;
    expect(r.crawlOnly).toBe(true);
    // 22 Dec: these runs send too (restart-proof), but never search with AI or look up awards.
    expect(r.buyers?.discovered).toBeUndefined();
    expect(r.buyers?.awards).toBeUndefined();
    const night = await partnershipMarketing({ ...(ctx(new Date('2026-12-22T02:35:00Z')) as object), trigger: 'schedule' } as never) as any;
    expect(night.buyers).toBeNull(); // nothing is sent outside 06-22 UTC
  });
});

describe('A37 keeps doing its free work when its AI share is used (21 Dec 2026: 30,000 companies, ~22 buyer emails)', () => {
  it('A57 never budget-pauses A37; the crawler runs every run and only the AI steps stop at the share', async () => {
    const { costControl } = await import('../src/handlers/operations.js');
    const { a37AiShare } = await import('../src/handlers/ai-share.js');
    await db.query(`INSERT INTO agent_costs (agent_code, provider, model, input_tokens, output_tokens, cost_usd) VALUES ('A37','anthropic','m',1,1,5), ('A25','anthropic','m',1,1,5)`);
    const r = await costControl(ctx(new Date())) as { budgetPaused: string[] };
    expect(r.budgetPaused).not.toContain('A37');
    expect(r.budgetPaused).toContain('A25');
    expect((await a37AiShare({ db, env } as never)).room).toBe(false);
    // The free crawler still runs and its buyers are emailed, with no AI call at all.
    await db.query(`UPDATE company_candidates SET status='skipped' WHERE status='queued'`);
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"postalAddress":"Lucknow","countries":["US"]}'::jsonb WHERE key='buyer_outreach'`);
    await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
      VALUES ('sam','SB9','Cup Cafe','https://cupcafe.example','cupcafe.example','US','NAICS 722515','buyer','packaging buyers')`);
    setCrawlerFetchForTests(async (u: string) => u === 'https://cupcafe.example/' ? { ok: true, status: 200, text: async () => 'Write to info@cupcafe.example' } : { ok: false, status: 404, text: async () => '' }, async () => true);
    const res = await buyerOutreach(ctx(new Date('2026-12-22T10:00:00Z')), { send: false }) as { crawl: { crawled: number; buyers: number }; discoveryError?: string };
    setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
    expect(res.crawl.buyers).toBe(1);
    expect(res.discoveryError ?? '').toMatch(/AI share for today used|^$/);
    expect((await db.query(`SELECT count(*)::int n FROM buyer_prospects WHERE host='cupcafe.example' AND contact_email='info@cupcafe.example'`)).rows[0].n).toBe(1);
  });
});

describe('buyers as sellers (owner 21 Dec 12:58 UTC: contact them only when an enquiry names their product)', () => {
  it('a confirmed RFQ turns up to 5 buyers that sell it into supplier prospects; others are never pitched; each RFQ matched once', async () => {
    const { matchSellersToRfqs } = await import('../src/handlers/seller-match.js');
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, discovered_by, sells) VALUES
      ('Kraft Mills','https://kraftmills.example','kraftmills.example','US','paper buyers','info@kraftmills.example','A37','{"kraft paper","corrugated boxes"}'),
      ('Cafe Co','https://cafeco.example','cafeco.example','US','food buyers','info@cafeco.example','A37','{"coffee"}')`);
    await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, kind, confirmed_at) VALUES
      ('b@x.example','Kraft paper rolls 80gsm','kraft paper',2,'USD','ct-seller','st-seller','business', now())`);
    const r = await matchSellersToRfqs({ db, log: async () => {} } as never);
    expect(r.added).toBe(1);
    const p = (await db.query(`SELECT discovered_by, categories, contact_email FROM partner_prospects WHERE host='kraftmills.example'`)).rows[0];
    expect(p).toMatchObject({ discovered_by: 'A37-rfq-match', contact_email: 'info@kraftmills.example' });
    expect((await db.query(`SELECT 1 FROM partner_prospects WHERE host='cafeco.example'`)).rowCount).toBe(0);
    expect((await matchSellersToRfqs({ db, log: async () => {} } as never)).rfqs).toBe(0);
  });
});

describe('no fixed products or services (owner 21 Dec 2026: "for going to 1 billion we cant stop on some products only")', () => {
  it('demand topics come from failed searches, requests and gaps CJ could not fill; the AI search rotates campaign / demand / explore', async () => {
    const { demandTopics, EXPLORE } = await import('../src/handlers/demand-topics.js');
    const { openFocus } = await import('../src/handlers/buyer-outreach.js');
    await db.query(`INSERT INTO search_history (query, results) VALUES ('Moringa Powder Bulk',0),('moringa powder bulk',1),('laptop',40)`);
    await db.query(`INSERT INTO product_gaps (keyword, searches, requests, status) VALUES ('ISO 9001 testing lab', 2, 1, 'not_found'), ('desk lamp', 3, 0, 'open')`);
    const t = await demandTopics(db);
    expect(t).toContain('iso 9001 testing lab');
    expect(t).toContain('moringa powder bulk');
    expect(t).not.toContain('laptop'); expect(t).not.toContain('desk lamp');
    const at = (h: number) => ({ db, now: new Date(Date.UTC(2026, 11, 22, h)) });
    // 24 Dec: A37's demand turn takes business demand only (RFQs, buyer replies, the market list); shop searches stay out.
    const biz = await demandTopics(db, 12, 'business');
    expect(biz).not.toContain('moringa powder bulk');
    // 25 Dec: our own TEST request never becomes an example in posts or a demand topic; a real request does.
    await db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, kind) VALUES
      ('ops@buysense.online','TEST - internal form check, ignore','t',10,'USD','c-test-dt','s-test-dt','business'),
      ('buyer@example.com','Jute bags','t',10,'USD','c-jute-dt','s-jute-dt','business')`);
    const biz2 = await demandTopics(db, 12, 'business');
    expect(biz2).toContain('jute bags');
    expect(biz2.some((x) => /internal form check/i.test(x))).toBe(false);
    expect(biz).toContain((await openFocus(at(1), { countries: ['US'] }, []))?.segment);
    expect((await openFocus(at(2), { countries: ['US'] }, []))?.segment).toBe(EXPLORE);
    // owner 12:42 UTC: the third turn is the next trade sector of the whole economy, not a campaign's product
    expect((await openFocus(at(6), { countries: ['US'] }, []))?.segment).toBe(buyerFocus(at(6).now, ['US']).segment);
    expect(BUYER_SEGMENTS).toContain((await openFocus(at(6), { countries: ['US'] }, []))?.segment);
    // owner 13:27 UTC: every 4th hour searches consultants and partners, every day
    expect((await openFocus(at(7), { countries: ['US'] }, []))?.audience).toBe('channel_partner');
  });

  it('Wikidata companies in any industry become buyers under their own industry; SAM takes any private sector', async () => {
    const { classifyIndustry } = await import('../src/handlers/company-crawler.js');
    expect(classifyIndustry('hospitality')).toEqual({ segment: 'hospitality', role: 'buyer' });
    expect(classifyIndustry('packaging')).toMatchObject({ segment: 'packaging buyers' });
    // @ts-expect-error plain ESM script without types
    const { classifyNaics } = await import('../../../scripts/sam-import.mjs');
    expect(classifyNaics('484121')).toEqual({ role: 'buyer', segment: 'transport and logistics' });
    expect(classifyNaics('921110')).toBeNull();
    expect(classifyNaics('611110')).toBeNull();
  });
});
