/** A37 supplier outreach (owner OK 17 Dec 2026: 50-75/day from info@buysense.online, ramp 25→50→75). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, outreachStopToken, emailPlainText, emailHtml, mailBodies } from '@gacp/db';
import { linearCap } from '../src/handlers/ramp.js';
import { isBounceNotice } from '../src/handlers/idle.js';
import { supplierOutreach, recordOutreachReply, acceptableContactEmail, dailyCap, composeOutreach, inputsLine, recordBounceReport } from '../src/handlers/outreach.js';
import { saveProspects } from '../src/handlers/procurement.js';
import { discoveryFocus, REGIONS, REGION_GROUPS } from '../src/handlers/ai.js';
import { TRADE_SECTORS } from '@gacp/core';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
let failNext: string | null = null;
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
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { if (failNext) { const e = failNext; failNext = null; throw new Error(e); } sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('supplier outreach rules', () => {
  it('accepts only published business addresses on the supplier domain', () => {
    expect(acceptableContactEmail('Sales@Acme-Supply.com', 'acme-supply.com')).toBe('sales@acme-supply.com');
    expect(acceptableContactEmail('sales@eu.acme-supply.com', 'acme-supply.com')).toBe('sales@eu.acme-supply.com');
    expect(acceptableContactEmail('acme@gmail.com', 'acme-supply.com')).toBeNull();
    expect(acceptableContactEmail('sales@other.com', 'acme-supply.com')).toBeNull();
    expect(acceptableContactEmail('noreply@acme-supply.com', 'acme-supply.com')).toBeNull();
  });
  it('owner 21 Dec 12:58 UTC: suppliers 200 a day now (buyers 600); a held ramp still holds; old warm-up shape still computes', async () => {
    const v = (await db.query(`SELECT value FROM system_settings WHERE key='supplier_outreach'`)).rows[0].value;
    expect(v.linear).toEqual({ startDate: '2026-12-21', start: 200, perDay: 0, max: 200 });
    expect(linearCap(v.linear, null, new Date('2026-12-21T10:00:00Z'), 25)).toBe(200);
    expect(linearCap(v.linear, null, new Date('2027-03-01T10:00:00Z'), 25)).toBe(200);
    expect(linearCap(v.linear, { at: 'x', cap: 80, reason: 'r' }, new Date('2027-03-01T10:00:00Z'), 25)).toBe(80);
    const old = { startDate: '2026-12-18', start: 75, perDay: 5, max: 250 };
    expect(linearCap(old, null, new Date('2026-12-28T10:00:00Z'), 25)).toBe(125);
  });

  it('a supplier is also offered sourcing for its own inputs in the same email (owner 17 Dec 17:58 UTC)', () => {
    const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'A', signature: 'S' };
    const m = composeOutreach({ name: 'Delta Mills', host: 'deltamills.example', kind: 'manufacturer', categories: ['textile manufacturing'], country_code: 'IN' }, 0, s, { SITE_URL: 'https://buysense.online', APP_ENCRYPTION_KEY: 'k' }, 'export@deltamills.example');
    expect(emailPlainText(m.text)).toContain('BuySense can also help you buy: if you source yarn, fabric, dyes, trims and packaging, you can post a free request for quotation at https://buysense.online/rfq/new');
    expect(inputsLine({ kind: 'software', categories: [] })).toBe('');
  });

  it('ramps 25 → 50 → 75 and never above 75', () => {
    const s = { enabled: true, startDate: '2026-12-17', ramp: [25, 50, 75, 500], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'A', signature: 'S' };
    expect(dailyCap(s, new Date('2026-12-16T15:00:00Z'))).toBe(0);
    expect(dailyCap(s, new Date('2026-12-18T15:00:00Z'))).toBe(25);
    expect(dailyCap(s, new Date('2026-12-19T15:00:00Z'))).toBe(50);
    expect(dailyCap(s, new Date('2026-12-21T15:00:00Z'))).toBe(75);
    expect(dailyCap(s, new Date('2027-01-30T15:00:00Z'))).toBe(75);
  });
  it('email is honest: no partner claim, no commitment, opt-out link and postal address', () => {
    const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'Shashwatek Innovations Pvt Ltd, Lucknow', signature: 'BuySense sourcing team' };
    const m = composeOutreach({ name: 'Acme', host: 'acme.com', kind: 'wholesaler', categories: ['office chairs'] }, 0, s, env, 'sales@acme.com');
    expect(m.text).toContain("We aren't making any commitment");
    expect(m.text).toContain('Shashwatek Innovations Pvt Ltd, Lucknow');
    expect(m.text).toContain(`t=${outreachStopToken(env, 'sales@acme.com')}`);
    expect(m.text).not.toMatch(/partner(ed)? with|our partner/i);
    // Owner 23 Dec 07:45 UTC: an invitation to message us on WhatsApp (we never message anyone on WhatsApp first).
    expect(m.text).toContain('Prefer WhatsApp? Message us: https://wa.me/919151554418?text=');
    expect(composeOutreach({ name: 'Acme', host: 'acme.com', kind: 'wholesaler', categories: [] }, 2, s, env, 'sales@acme.com').text).toContain('last follow-up');
  });
  it('a seller matched to a real RFQ hears about that buyer enquiry (demand first, owner 21 Dec 16:36 UTC)', () => {
    const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'Shashwatek Innovations Pvt Ltd, Lucknow', signature: 'BuySense sourcing team' };
    const m = composeOutreach({ name: 'Kraft Mills', host: 'kraftmills.example', kind: 'other', categories: ['kraft paper'], discovered_by: 'A37-rfq-match' }, 0, s, env, 'info@kraftmills.example');
    expect(m.subject).toBe('Kraft paper: a business buyer asks for your quote');
    expect(m.text).toContain('A business buyer has asked us for quotes for kraft paper');
    expect(composeOutreach({ name: 'K', host: 'k.example', kind: 'other', categories: ['kraft paper'], discovered_by: 'A37-rfq-match' }, 1, s, env, 'a@k.example').subject).toBe('Re: Kraft paper: a business buyer asks for your quote');
    expect(composeOutreach({ name: 'K', host: 'k.example', kind: 'manufacturer', categories: ['kraft paper'], discovered_by: 'A20' }, 0, s, env, 'a@k.example').subject).not.toMatch(/a business buyer asks/);
    // 29 Dec 2026: no first-email subject may start with "Buy" (spam score).
    for (const kind of ['other', 'manufacturer', 'distributor'] as const) for (const by of ['A37-rfq-match', 'A20', 'A37']) for (const step of [0, 1])
      expect(composeOutreach({ name: 'K', host: 'k.example', kind, categories: ['buy-back boxes'], discovered_by: by }, step, s, env, 'a@k.example').subject).not.toMatch(/^(re:\s*)?buy/i);
  });
  it('worldwide wording for non-US suppliers, US wording for US suppliers (owner 17 Dec: worldwide)', () => {
    const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'Shashwatek Innovations Pvt Ltd, Lucknow', signature: 'BuySense sourcing team' };
    const de = composeOutreach({ name: 'Kraft', host: 'kraft.de', kind: 'manufacturer', categories: ['tools'], country_code: 'DE' }, 0, s, env, 'sales@kraft.de');
    expect(de.subject).toBe('Wholesale enquiry: your tools'); // names their own products (21 Dec 16:28 UTC)
    expect(de.text).toMatch(/Which \*\*countries do you ship to/);
    expect(de.text).not.toMatch(/US shoppers/);
    expect(de.text).toContain("We aren't making any commitment");
    const us = composeOutreach({ name: 'Acme', host: 'acme.com', kind: 'wholesaler', categories: [], country_code: 'US' }, 0, s, env, 'sales@acme.com');
    expect(us.subject).toBe('Wholesale enquiry from BuySense (US buyers)');
  });
  it('A20 discovery rotates through every region and every focus; dropship stays US (US delivery)', () => {
    const seen = new Set<string>(); const day = 86_400_000;
    for (let d = 0; d < 8 * REGION_GROUPS.length; d++) { const f = discoveryFocus(new Date(d * day)); seen.add(`${f.kind}|${f.region}`); if (f.kind === 'dropship') expect(f.region).toBe('United States'); }
    expect(new Set([...seen].map((x) => x.split('|')[1])).size).toBe(REGION_GROUPS.length + 2); // groups of 5 countries, plus the US (dropship) and India (exporters)
    expect(new Set(REGION_GROUPS.flatMap((g) => g.split(', '))).size).toBe(REGIONS.length); // every country is in a group
    expect(seen.has('manufacturer|India')).toBe(true); // India sourcing desk gets its own supplier turn (GMV strategy)
    // 22 Dec: Indian exporters reach every trade sector (fresh fruit and vegetables included), on topic days too.
    const india = new Set<string>();
    for (let t = 0; t < 8 * TRADE_SECTORS.length; t++) { const f = discoveryFocus(new Date(0), t); if (/^export-oriented manufacturers in India/.test(f.ask)) india.add(f.ask); }
    expect(india.size).toBe(TRADE_SECTORS.length);
    expect([...india].some((a) => /fresh fruit and vegetables/.test(a))).toBe(true);
  });
});

describe('A37 supplier outreach run', () => {
  it('sends within the cap, follows up twice at most, stops on reply, suppression and opt-out', async () => {
    // Prospects: 3 with valid published emails, 1 with an email from an off-site page (dropped), 1 affiliate programme (never emailed).
    await saveProspects(db, 'A20', [
      { kind: 'wholesaler', name: 'Acme Supply', website: 'https://acme-supply.com', country: 'US', categories: ['office chairs'], contactEmail: 'sales@acme-supply.com', contactSource: 'https://acme-supply.com/contact' },
      { kind: 'distributor', name: 'Beta Dist', website: 'https://beta-dist.com', country: 'US', contactEmail: 'info@beta-dist.com', contactSource: 'https://beta-dist.com/about' },
      { kind: 'manufacturer', name: 'Gamma Mfg', website: 'https://gamma-mfg.com', country: 'US', contactEmail: 'wholesale@gamma-mfg.com', contactSource: 'https://gamma-mfg.com/wholesale' },
      { kind: 'manufacturer', name: 'Delta', website: 'https://delta.com', contactEmail: 'sales@delta.com', contactSource: 'https://some-directory.com/delta' },
    ]);
    await db.query(`INSERT INTO partner_prospects (kind, name, website, host, discovered_by, contact_email) VALUES ('affiliate_programme','Prog','https://prog.com','prog.com','A16','aff@prog.com')`);
    expect((await db.query(`SELECT contact_email FROM partner_prospects WHERE host='delta.com'`)).rows[0].contact_email).toBeNull();
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('info@beta-dist.com','owner')`);

    const day0 = new Date('2026-12-18T15:20:00Z');
    await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[2]}'::jsonb WHERE key='supplier_outreach'`);
    const r1 = await supplierOutreach(ctx(day0));
    expect(r1).toMatchObject({ cap: 2, sent: 1 }); // 2/8 runs left → 1 this run
    const r2 = await supplierOutreach(ctx(new Date('2026-12-18T21:20:00Z')));
    expect(r2).toMatchObject({ sent: 1, sentToday: 2 });
    expect((await supplierOutreach(ctx(new Date('2026-12-18T22:20:00Z')))).sent ?? 0).toBe(0); // cap reached
    expect(sent.map((m) => m.to).sort()).toEqual(['sales@acme-supply.com', 'wholesale@gamma-mfg.com']);
    expect(sent[0].headers['List-Unsubscribe']).toMatch(/^<https:\/\/buysense\.online\/api\/outreach\/stop\?e=/);
    expect((await db.query(`SELECT count(*)::int n FROM partner_prospects WHERE status='contacted'`)).rows[0].n).toBe(2);

    // sent_at is now(); move the first emails back 6 days so follow-up 1 is due.
    await db.query(`UPDATE outreach_log SET sent_at = now() - interval '6 days' WHERE direction='out'`);
    await db.query(`UPDATE system_settings SET value = value || '{"ramp":[10]}'::jsonb WHERE key='supplier_outreach'`);
    // Gamma replies: no more follow-ups to Gamma.
    expect(await recordOutreachReply(db, 'Jane@Gamma-Mfg.com', 'Re: Wholesale enquiry from BuySense (US buyers)')).toBe(true);
    expect(await recordOutreachReply(db, 'someone@unrelated.com', 'Hello')).toBe(false);
    sent.length = 0;
    const r3 = await supplierOutreach(ctx(new Date('2026-12-24T22:20:00Z')));
    expect(r3).toMatchObject({ followUps: 1 });
    expect(sent.map((m) => m.to)).toEqual(['sales@acme-supply.com']);
    expect(sent[0].subject).toMatch(/^Re: /);
    expect((await db.query(`SELECT status FROM partner_prospects WHERE host='gamma-mfg.com'`)).rows[0].status).toBe('replied');

    // Follow-up 2 at day 12, then nothing more.
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '8 days' WHERE direction='out'`);
    sent.length = 0;
    await supplierOutreach(ctx(new Date('2026-12-31T22:20:00Z')));
    expect(sent).toHaveLength(1); expect(sent[0].text).toContain('last follow-up');
    await db.query(`UPDATE outreach_log SET sent_at = sent_at - interval '30 days' WHERE direction='out'`);
    sent.length = 0;
    await supplierOutreach(ctx(new Date('2027-01-31T22:20:00Z')));
    expect(sent).toHaveLength(0);
    expect((await db.query(`SELECT count(*)::int n FROM outreach_log WHERE direction='out' AND to_email='sales@acme-supply.com'`)).rows[0].n).toBe(3);

    // A rejected recipient is suppressed and never retried.
    await saveProspects(db, 'A20', [{ kind: 'wholesaler', name: 'Epsilon', website: 'https://epsilon.com', contactEmail: 'sales@epsilon.com', contactSource: 'https://epsilon.com/contact' }]);
    failNext = '550 5.1.1 user unknown';
    await supplierOutreach(ctx(new Date('2027-01-31T22:20:00Z')));
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='sales@epsilon.com'`)).rows[0].reason).toBe('bounce');
    sent.length = 0;
    await supplierOutreach(ctx(new Date('2027-02-01T22:20:00Z')));
    expect(sent.map((m) => m.to)).not.toContain('sales@epsilon.com');

    // Disabled → nothing at all.
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":false}'::jsonb WHERE key='supplier_outreach'`);
    expect((await supplierOutreach(ctx(new Date('2027-02-02T15:20:00Z')))).skipped).toMatch(/disabled/);
  });
});

describe('formatted emails (owner 19 Dec 2026: plain text gets no replies)', () => {
  const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'Shashwatek Innovations Pvt Ltd, Lucknow', signature: 'Anurag, BuySense' };
  it('outreach goes as HTML with bold highlights, a button, lists and a small footer, plus a clean plain-text fallback', () => {
    const m = composeOutreach({ name: 'Acme <b>', host: 'acme.com', kind: 'wholesaler', categories: ['paper'], country_code: 'GB' }, 0, s as never, env, 'sales@acme.com');
    const b = mailBodies({ text: m.text, subject: m.subject });
    expect(b.html).toContain('<strong>What we do for you</strong>');
    expect(b.html).toContain('<strong>What we need from you</strong>');
    expect(b.html).toContain('href="https://buysense.online/supplier"');
    expect(b.html).toContain('>Register as a supplier (free)</a>');
    expect(b.html).toMatch(/<ol [^>]*><li/);
    expect(b.html).toContain('Acme &lt;b&gt; team'); // names are escaped
    expect(b.html).toMatch(/border-top:1px solid #e5e7eb.*reply &quot;stop&quot;/s); // opt-out sits in the grey footer
    expect(b.text).not.toContain('**');
    expect(b.text).not.toContain('[[');
    expect(b.text).toContain('Register as a supplier (free): https://buysense.online/supplier');
    expect(b.text).toContain('\n-- \n');
    expect(b.text).toMatch(/\n\n/); // paragraphs keep a blank line between them
  });
  it('plainOnly skips HTML; unsafe button links are not turned into buttons', () => {
    expect(mailBodies({ text: 'Hi', subject: 's', plainOnly: true })).toEqual({ text: 'Hi' });
    expect(emailHtml('[[Click|javascript:alert(1)]]')).not.toContain('href="javascript');
  });
  it('sendMail sends both versions', async () => {
    sent.length = 0;
    const { sendMail } = await import('@gacp/db');
    await sendMail(db, { SMTP_USER: 'info@buysense.online', SMTP_PASSWORD: 'x' }, { kind: 'owner_message', to: 'a@b.com', subject: 'Hello', text: 'Hi **there**\n\n[[Open|https://buysense.online]]' });
    expect(sent[0].text).toBe('Hi there\n\nOpen: https://buysense.online');
    expect(sent[0].html).toContain('<strong>there</strong>');
  });
  it('22 Dec: the whole world except Pakistan, sanctioned, EU and opt-in-law countries; Singapore subjects start with <ADV>', async () => {
    await saveProspects(db, 'A20', [
      { kind: 'wholesaler', name: 'Karachi Co', website: 'https://karachi-co.com', country: 'PK', contactEmail: 'sales@karachi-co.com', contactSource: 'https://karachi-co.com/contact' },
      { kind: 'wholesaler', name: 'Berlin Co', website: 'https://berlinware.de', contactEmail: 'info@berlinware.de', contactSource: 'https://berlinware.de/kontakt' },
      { kind: 'wholesaler', name: 'Shenzhen Co', website: 'https://shenzhen-co.com', country: 'CN', contactEmail: 'sales@shenzhen-co.com', contactSource: 'https://shenzhen-co.com/contact' },
      { kind: 'wholesaler', name: 'Lion City Co', website: 'https://lioncity-co.com', country: 'SG', contactEmail: 'sales@lioncity-co.com', contactSource: 'https://lioncity-co.com/contact' },
      { kind: 'wholesaler', name: 'Lagos Co', website: 'https://lagos-co.com', country: 'NG', contactEmail: 'sales@lagos-co.com', contactSource: 'https://lagos-co.com/contact' },
    ]);
    await db.query(`UPDATE partner_prospects SET status='not_suitable' WHERE status='prospect' AND host NOT IN ('karachi-co.com','berlinware.de','shenzhen-co.com','lioncity-co.com','lagos-co.com')`);
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"ramp":[10]}'::jsonb WHERE key='supplier_outreach'`);
    await db.query(`UPDATE outreach_log SET sent_at = now() - interval '60 days'`);
    await db.query(`UPDATE partner_prospects SET status='not_suitable' WHERE status IN ('contacted','replied')`);
    sent.length = 0;
    await supplierOutreach(ctx(new Date('2026-12-28T22:20:00Z')));
    expect(sent.map((m) => m.to).sort()).toEqual(['sales@lagos-co.com', 'sales@lioncity-co.com']);
    expect(sent.find((m) => m.to === 'sales@lioncity-co.com')!.subject).toMatch(/^<ADV> /);
    expect(sent.find((m) => m.to === 'sales@lagos-co.com')!.subject).not.toMatch(/<ADV>/);
  });
});

describe('owner-named supplier: testing lab (owner 18 Dec 2026, MATEST Labs)', () => {
  it('testing and inspection labs get a services invite, not a wholesale enquiry', () => {
    const s = { enabled: true, startDate: '2026-12-17', ramp: [25], rampStepDays: 2, followUpDays: [5, 12], postalAddress: 'A', signature: 'S' };
    const m = composeOutreach({ name: 'MATEST Labs', host: 'matestlabs.com', kind: 'other', categories: ['product testing and certification services'], country_code: 'US' }, 0, s as never, env, 'connect@matestlabs.com');
    expect(m.subject).toBe('Product testing partners for BuySense business buyers');
    expect(m.text).toMatch(/register as a service supplier/);
    expect(emailPlainText(m.text)).toContain('Register as a supplier (free): https://buysense.online/supplier');
    expect(m.text).toMatch(/won't describe you as a partner unless you register/);
    expect(m.text).not.toMatch(/wholesale|dropship/i);
    expect(m.text).toMatch(/api\/outreach\/stop\?e=connect%40matestlabs\.com/);
    expect(composeOutreach({ name: 'MATEST Labs', host: 'matestlabs.com', kind: 'other', categories: ['product testing'], country_code: 'US' }, 2, s as never, env, 'connect@matestlabs.com').text).toMatch(/last follow-up/);
  });

  it('add-supplier script: own-domain email only, no EU, https; owner-named lab is invited first by A37', async () => {
    // @ts-expect-error plain .mjs script without types
    const { supplierRow } = await import('../../../scripts/add-supplier.mjs');
    const base = { name: 'MATEST Labs', website: 'https://matestlabs.com/', email: 'connect@matestlabs.com', country: 'us', kind: 'other', categories: 'product testing and certification services' };
    expect(supplierRow(base).row).toMatchObject({ host: 'matestlabs.com', country: 'US', categories: ['product testing and certification services'] });
    expect(supplierRow({ ...base, email: 'matest@gmail.com' }).error).toMatch(/own domain/);
    // Owner 19 Dec: an address published on the company's own site but on another domain needs that page (checked when run).
    expect(supplierRow({ ...base, email: 'matest@gmail.com', 'source-url': 'https://other.test/contact' }).error).toMatch(/https page on matestlabs.com/);
    expect(supplierRow({ ...base, email: 'matest@gmail.com', 'source-url': 'https://www.matestlabs.com/contact-us' }).row).toMatchObject({ email: 'matest@gmail.com', pageCheck: true });
    expect(supplierRow(base).row.pageCheck).toBe(false);
    expect(supplierRow({ ...base, website: 'http://matestlabs.com' }).error).toMatch(/https/);
    expect(supplierRow({ ...base, country: 'DE' }).error).toMatch(/EU/);
    expect(supplierRow({ ...base, kind: 'affiliate_programme' }).error).toMatch(/kind/);

    const { execFileSync } = await import('node:child_process');
    const script = new URL('../../../scripts/add-supplier.mjs', import.meta.url).pathname;
    const out = JSON.parse(execFileSync('node', [script, '--name', 'MATEST Labs', '--website', 'https://matestlabs.com/', '--email', 'connect@matestlabs.com', '--country', 'US',
      '--kind', 'other', '--categories', 'product testing and certification services'], { env: { ...process.env, DATABASE_URL: DB } }).toString());
    expect(out).toMatchObject({ created: true, status: 'prospect' });
    expect(JSON.stringify(out)).not.toContain('@'); // the public run log never shows the address
    expect((await db.query(`SELECT count(*)::int n FROM audit_logs WHERE action='supplier_prospect_added_by_owner'`)).rows[0].n).toBe(1);

    // A newer crawler find in the same country waits behind the owner-named lab.
    await saveProspects(db, 'A20', [{ kind: 'manufacturer', name: 'Zeta Mfg', website: 'https://zeta-mfg.com', country: 'US', contactEmail: 'sales@zeta-mfg.com', contactSource: 'https://zeta-mfg.com/contact' }]);
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"ramp":[1]}'::jsonb WHERE key='supplier_outreach'`);
    await db.query(`UPDATE outreach_log SET sent_at = now() - interval '30 days'`); // earlier tests' sends are not today's
    await db.query(`UPDATE partner_prospects SET status='not_suitable' WHERE status IN ('contacted','replied')`); // no follow-ups from the earlier test
    sent.length = 0;
    const r = await supplierOutreach(ctx(new Date('2026-12-18T21:20:00Z')));
    expect(r).toMatchObject({ sent: 1 });
    expect(sent.map((m) => m.to)).toEqual(['connect@matestlabs.com']);
    expect(sent[0].subject).toBe('Product testing partners for BuySense business buyers');
    expect((await db.query(`SELECT status FROM partner_prospects WHERE host='matestlabs.com'`)).rows[0].status).toBe('contacted');
  });
});

describe('Send email from info@ (owner 19 Dec 2026: all emails from info@buysense)', () => {
  it('queues one owner-requested email with cc, sends it from the site mailer, skips opted-out recipients', async () => {
    // @ts-expect-error plain .mjs script without types
    const { ownerEmail } = await import('../../../scripts/send-owner-email.mjs');
    const base = { to: 'Buyer.One@contact.test', cc: 'supplier.two@contact.test, buyer.one@contact.test', subject: 'Listing Paper Arizona on BuySense', body: 'Dear Ankitt ji,\nWe would like to list Paper Arizona on BuySense.' };
    expect(ownerEmail(base).mail).toEqual({ to: 'buyer.one@contact.test', cc: ['supplier.two@contact.test'], subject: base.subject, body: base.body, priority: 'normal', sender_name: null });
    expect(ownerEmail({ ...base, priority: 'urgent' }).error).toMatch(/priority/);
    expect(ownerEmail({ ...base, sender_name: 'Anurag Srivastava' }).mail.sender_name).toBe('Anurag Srivastava');
    expect(ownerEmail({ ...base, sender_name: 'x <a@b.c>' }).error).toMatch(/sender_name/);
    expect(ownerEmail({ ...base, to: 'a@x.com,b@y.com' }).error).toMatch(/one email/);
    expect(ownerEmail({ ...base, subject: 'a\nb' }).error).toMatch(/one line/);
    expect(ownerEmail({ ...base, cc: 'a@x.com,b@x.com,c@x.com,d@x.com,e@x.com,f@x.com' }).error).toMatch(/up to 5/);

    const { execFileSync } = await import('node:child_process');
    const { writeFileSync } = await import('node:fs');
    writeFileSync('/tmp/owner-body.txt', base.body);
    const script = new URL('../../../scripts/send-owner-email.mjs', import.meta.url).pathname;
    const out = JSON.parse(execFileSync('node', [script, '--to', base.to, '--cc', base.cc, '--subject', base.subject, '--body-file', '/tmp/owner-body.txt'], { env: { ...process.env, DATABASE_URL: DB } }).toString());
    expect(out.cc).toBe(1);
    expect(JSON.stringify(out)).not.toMatch(/buyer\.one|supplier\.two|Listing Paper|Dear Ankitt/); // only the queue id and counts reach the public run log
    // 24 Dec: the workflow passes only the event file, so the inputs never appear in the run log's env or command line.
    writeFileSync('/tmp/owner-event.json', JSON.stringify({ inputs: { to: 'event@inputs.test', cc: '', subject: 'From the event file', body: 'Line one of the body\\nline two of it.', priority: 'reply' } }));
    const ev = JSON.parse(execFileSync('node', [script, '--event-file', '/tmp/owner-event.json'], { env: { ...process.env, DATABASE_URL: DB } }).toString());
    expect(JSON.stringify(ev)).not.toMatch(/event@inputs|From the event/);
    expect((await db.query(`SELECT subject, body, priority FROM owner_outbox WHERE id=$1`, [ev.queued])).rows[0]).toEqual({ subject: 'From the event file', body: 'Line one of the body\nline two of it.', priority: 'reply' });
    await db.query(`DELETE FROM owner_outbox WHERE id=$1`, [ev.queued]);
    // 25 Dec: a batch in one run (Actions minutes): all checked first, opted-out skipped, only ids and counts logged.
    const { ownerEmailBatch } = await import('../../../scripts/send-owner-email.mjs');
    expect(ownerEmailBatch([base, { ...base, to: 'bad' }]).error).toMatch(/email 2/);
    expect(ownerEmailBatch([base, base]).error).toMatch(/twice/);
    expect(ownerEmailBatch(Array.from({ length: 26 }, (_, i) => ({ ...base, to: `p${i}@x.test` }))).error).toMatch(/at most 25/);
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('batch.gone@optout.test','opt_out') ON CONFLICT DO NOTHING`);
    const batch = [{ to: 'batch.one@inputs.test', subject: 'Batch subject one', body: 'Body of the first batch email.' },
      { to: 'batch.two@inputs.test', cc: ['batch.cc@inputs.test'], subject: 'Batch subject two', body: 'Body of the second batch email.', priority: 'deal' },
      { to: 'batch.gone@optout.test', subject: 'Batch subject three', body: 'Body of the third batch email.' }];
    writeFileSync('/tmp/owner-batch-event.json', JSON.stringify({ inputs: { to: '', subject: '', body: '', priority: 'bulk', batch: JSON.stringify(batch) } }));
    const bo = JSON.parse(execFileSync('node', [script, '--event-file', '/tmp/owner-batch-event.json'], { env: { ...process.env, DATABASE_URL: DB } }).toString());
    expect(bo).toMatchObject({ emails: 2, optedOut: 1 });
    expect(JSON.stringify(bo)).not.toMatch(/inputs\.test|Batch subject|Body of/);
    expect((await db.query(`SELECT to_email, cc, priority FROM owner_outbox WHERE id = ANY($1) ORDER BY to_email`, [bo.queued])).rows)
      .toEqual([{ to_email: 'batch.one@inputs.test', cc: [], priority: 'bulk' }, { to_email: 'batch.two@inputs.test', cc: ['batch.cc@inputs.test'], priority: 'deal' }]);
    writeFileSync('/tmp/owner-batch-bad.json', JSON.stringify({ inputs: { batch: JSON.stringify([batch[0], { to: 'x' }]) } }));
    expect(() => execFileSync('node', [script, '--event-file', '/tmp/owner-batch-bad.json'], { env: { ...process.env, DATABASE_URL: DB }, stdio: 'pipe' })).toThrow();
    expect((await db.query(`SELECT count(*)::int n FROM owner_outbox WHERE to_email='batch.one@inputs.test'`)).rows[0].n).toBe(1); // nothing from the bad batch
    await db.query(`DELETE FROM owner_outbox WHERE id = ANY($1)`, [bo.queued]);
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by) VALUES ('gone@optout.test','Hello there','This person opted out earlier on.','test')`);
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('gone@optout.test','opt_out') ON CONFLICT DO NOTHING`);
    sent.length = 0;
    const { sendOwnerOutbox } = await import('@gacp/db');
    expect(await sendOwnerOutbox(db as never, env)).toEqual({ sent: 1, failed: 1 });
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ to: 'buyer.one@contact.test', cc: ['supplier.two@contact.test'], subject: base.subject });
    expect((await db.query(`SELECT status FROM owner_outbox WHERE to_email='buyer.one@contact.test'`)).rows[0].status).toBe('sent');
    expect((await db.query(`SELECT kind FROM email_log WHERE to_email='buyer.one@contact.test'`)).rows[0].kind).toBe('owner_message');
    expect(await sendOwnerOutbox(db as never, env)).toEqual({ sent: 0, failed: 0 });
    // 23 Dec: replies and live-deal emails leave before older bulk invitations.
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by, priority, created_at) VALUES
      ('bulk@invite.test','Invitation','A bulk invitation queued first.','test','bulk', now() - interval '1 hour'),
      ('deal@buyer.test','Your quote','A live deal email queued later.','test','deal', now()),
      ('reply@buyer.test','Re: your question','An answer to someone who wrote to us.','test','reply', now())`);
    sent.length = 0;
    expect(await sendOwnerOutbox(db as never, env, 2)).toEqual({ sent: 2, failed: 0 });
    expect(sent.map((m) => m.to)).toEqual(['reply@buyer.test', 'deal@buyer.test']);
    const { ownerOutboxStatus } = await import('@gacp/db');
    expect(await ownerOutboxStatus(db as never)).toMatchObject({ queued: 1, runsToClear: 1 });
    // 23 Dec audit: per-email rows with bounce / opt-out flags.
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('deal@buyer.test','bounce') ON CONFLICT DO NOTHING`);
    const { ownerOutboxRows } = await import('@gacp/db');
    const rows = await ownerOutboxRows(db as never, 48);
    expect(rows.find((r) => r.to === 'deal@buyer.test')).toMatchObject({ status: 'sent', bounced: true, optedOut: false });
    expect(rows.find((r) => r.to === 'reply@buyer.test')).toMatchObject({ status: 'sent', bounced: false });
    expect(rows.some((r) => r.status === 'queued')).toBe(true);
  });
});

describe('audit evidence (23 Dec)', () => {
  it('page views by path, requests by kind, and how soon each opt-out came after our email', async () => {
    const { auditEvidence } = await import('@gacp/db');
    await db.query(`INSERT INTO page_views_daily (day, path, source, country_code, views) VALUES (current_date, '/rfq/overpaying', 'direct', 'US', 3), (current_date, '/p/x', 'direct', 'US', 9)
      ON CONFLICT DO NOTHING`);
    await db.query(`INSERT INTO outreach_log (direction, subject, status, created_by, to_email, sent_at) VALUES
      ('out','Hi','sent','A37','scan@corp.example', now() - interval '30 seconds'), ('out','Hi','sent','A37','person@corp.example', now() - interval '3 hours')`);
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('scan@corp.example','opt_out'), ('person@corp.example','opt_out') ON CONFLICT DO NOTHING`);
    const ev = await auditEvidence(db as never, 7);
    expect(ev.pages).toContainEqual({ path: '/rfq/overpaying', views: 3 });
    expect(ev.pages.some((p: { path: string }) => p.path.startsWith('/p/'))).toBe(false);
    const o = ev.optOuts.find((r: { reason: string }) => r.reason === 'opt_out');
    expect(o.within_2_min).toBeGreaterThanOrEqual(1);
    expect(o.later).toBeGreaterThanOrEqual(1);
    expect(Array.isArray(ev.requests)).toBe(true);
    // one page in detail: where its views came from, and the RFQ form counts
    await db.query(`INSERT INTO page_views_daily (day, path, source, country_code, views) VALUES (current_date, '/rfq/new', 'internal', 'IN', 4), (current_date, '/rfq/new', 'facebook', 'NG', 2)
      ON CONFLICT DO NOTHING`);
    await db.query(`INSERT INTO funnel_daily (day, step, country_code, n) VALUES (current_date, 'rfq_form_start', 'NG', 2), (current_date, 'rfq_submit_error', 'NG', 1) ON CONFLICT DO NOTHING`);
    const rf = await auditEvidence(db as never, 7, '/rfq/new');
    expect(rf.pageDetail.bySource).toEqual(expect.arrayContaining([{ source: 'internal', views: 4 }, { source: 'facebook', views: 2 }]));
    expect(rf.pageDetail.byCountry).toContainEqual({ country: 'NG', views: 2 });
    expect(rf.rfqForm).toEqual([{ step: 'rfq_form_start', n: 2 }, { step: 'rfq_submit_error', n: 1 }]);
    expect(rf.rfqFormByCountry).toEqual([{ step: 'rfq_form_start', country: 'NG', n: 2 }, { step: 'rfq_submit_error', country: 'NG', n: 1 }]);
    expect((await auditEvidence(db as never, 7, "x' OR 1=1")).pageDetail.path).toBe('/rfq/new'); // odd input falls back
  });
});

describe('bounce reports suppress the failed address', () => {
  it('a permanent failure for one of our recipients is suppressed; temporary or unknown ones are not', async () => {
    await db.query(`INSERT INTO outreach_log (direction, subject, status, created_by, to_email) VALUES ('out','Hi','sent','A37','gone@deadco.example'),('out','Hi','sent','A37','slow@busy.example')`);
    const dsn = (to: string, status: string) => `From: Mail Delivery System <MAILER-DAEMON@mx.hostinger.com>\r\nSubject: Undelivered Mail Returned to Sender\r\n\r\nReporting-MTA: dns; mx\r\nFinal-Recipient: rfc822; ${to}\r\nAction: failed\r\nStatus: ${status}\r\nDiagnostic-Code: smtp; ${status.startsWith('5') ? '550 5.1.1 user unknown' : '451 4.7.1 try later'}\r\n`;
    expect(await recordBounceReport(db, dsn('Gone@DeadCo.example', '5.1.1'))).toBe('gone@deadco.example');
    expect((await db.query(`SELECT reason FROM outreach_suppressions WHERE email='gone@deadco.example'`)).rows[0]?.reason).toBe('bounce');
    expect(await recordBounceReport(db, dsn('slow@busy.example', '4.7.1'))).toBeNull();
    expect(await recordBounceReport(db, dsn('stranger@else.example', '5.1.1'))).toBeNull();
    // 23 Dec: a bounce for an email sent from the owner outbox is ours too.
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by, status, sent_at) VALUES ('creator@blog.example','Hello there','A short hand-written note for the test.','test','sent',now())`);
    expect(await recordBounceReport(db, dsn('creator@blog.example', '5.1.1'))).toBe('creator@blog.example');
  });

  it('23 Dec: reads "Unknown To address" and "access denied" reports, and leaves a full mailbox alone', async () => {
    await db.query(`INSERT INTO outreach_log (direction, subject, status, created_by, to_email) VALUES ('out','Hi','sent','A37','sales@unknown.example'),('out','Hi','sent','A37','info@tenant.example'),('out','Hi','sent','A37','info@full.example')`);
    const plain = (body: string) => `From: Mail Delivery System <MAILER-DAEMON@mx.hostinger.com>\r\nSubject: Mail delivery failed\r\n\r\n${body}\r\n`;
    expect(await recordBounceReport(db, plain('Unknown To address <sales@unknown.example>'))).toBe('sales@unknown.example');
    expect(await recordBounceReport(db, plain('Your message to info@tenant.example could not be delivered. 550 5.4.1 Recipient address rejected: Access denied.'))).toBe('info@tenant.example');
    expect(await recordBounceReport(db, plain('Your message to info@full.example could not be delivered. 552 5.2.2 Mailbox full.'))).toBeNull();
    expect((await db.query(`SELECT count(*)::int n FROM outreach_suppressions WHERE email='info@full.example'`)).rows[0].n).toBe(0);
  });

  it('24 Dec: domain-not-found and "permanent error" reports count, our own address is skipped, and a person\'s reply never does', async () => {
    await db.query(`INSERT INTO outreach_log (direction, subject, status, created_by, to_email) VALUES ('out','Hi','sent','A37','buyer@nodomain.example'),
      ('out','Hi','sent','A37','info@dnsgone.example'),('out','Hi','sent','A37','ceo@realco.example')`);
    // Exim style: our own sending address comes first, the failed one after it; no DSN status line.
    const exim = `From: Mail Delivery System <Mailer-Daemon@relay.example>\r\nSubject: Mail delivery failed: returning message to sender\r\n\r\nA message that you sent from info@buysense.online could not be delivered to one or more of its recipients. This is a permanent error. The following address(es) failed:\r\n\r\n  buyer@nodomain.example\r\n    host lookup failed\r\n`;
    expect(await recordBounceReport(db, exim)).toBe('buyer@nodomain.example');
    const gmail = `From: Mail Delivery Subsystem <mailer-daemon@googlemail.com>\r\nSubject: Delivery Status Notification (Failure)\r\n\r\nAddress not found\r\nYour message wasn't delivered to info@dnsgone.example because the domain dnsgone.example couldn't be found.\r\nDNS Error: DNS type 'mx' lookup of dnsgone.example responded with code NXDOMAIN\r\n`;
    expect(await recordBounceReport(db, gmail)).toBe('info@dnsgone.example');
    // A person writing from an address we emailed is never counted as a bounce of that address.
    const human = `From: Ceo <ceo@realco.example>\r\nSubject: Re: Hi\r\n\r\nThanks. Your earlier email could not be delivered to our old desk, which does not exist now; write to me at ceo@realco.example.\r\n`;
    expect(await recordBounceReport(db, human)).toBeNull();
    expect((await db.query(`SELECT count(*)::int n FROM outreach_suppressions WHERE email='ceo@realco.example'`)).rows[0].n).toBe(0);
  });

  it('24 Dec: a report is known by sender, sender name or subject; a reply never is', () => {
    expect(isBounceNotice('MAILER-DAEMON@mx.example', '', 'anything')).toBe(true);
    expect(isBounceNotice('noreply@mx.example', 'Mail Delivery Subsystem', 'Delivery Status Notification (Failure)')).toBe(true);
    expect(isBounceNotice('it@company.example', 'Company IT', 'Undeliverable: Wholesale enquiry from BuySense')).toBe(true);
    expect(isBounceNotice('jane@company.example', 'Jane', 'Re: Undeliverable: Wholesale enquiry')).toBe(false);
    expect(isBounceNotice('jane@company.example', 'Jane', 'Re: Wholesale enquiry from BuySense')).toBe(false);
    expect(isBounceNotice('jane@company.example', 'Jane', 'Your delivery request for rice')).toBe(false);
  });
});
