// 23 Dec live check: 0 of 247 contract winners became leads; 85% of buyer emails went to the US (D22c).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { confirmedOwnSite, siteCandidates, postcodeOf, nameWords, parseContractsFinder } from '../src/handlers/contract-awards.js';
import { buyerOutreach, countryDailyMax } from '../src/handlers/buyer-outreach.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = (now: Date) => { let state: Record<string, unknown> = {};
  return { db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {}, log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never; };
const page = (html: string) => ({ ok: true, status: 200, url: undefined, text: async () => html, headers: { get: () => 'text/html' } });
const none = { ok: false, status: 404, text: async () => '', headers: { get: () => 'text/html' } };

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { setCrawlerFetchForTests(null); await db?.end(); });

describe('contract winners: free own-site check (23 Dec)', () => {
  it('names, postcodes and candidate domains', () => {
    expect(nameWords('TAYCARE MEDICAL LIMITED')).toEqual(['taycare', 'medical']);
    expect(postcodeOf('Unit 2\r\nRoyds Close LS12 6LL', 'GB')).toBe('LS126LL');
    expect(postcodeOf('12 Smith St Parramatta NSW 2150', 'AU')).toBe('2150');
    expect(siteCandidates('TAYCARE MEDICAL LIMITED', 'GB')).toEqual(['taycaremedical.co.uk', 'taycaremedical.com', 'taycaremedical.uk', 'taycare-medical.co.uk', 'taycare-medical.com', 'taycare-medical.uk']);
    const cf = parseContractsFinder({ releases: [{ tender: { mainProcurementCategory: 'goods', title: 'Wound dressings' }, parties: [{ id: 's1', roles: ['supplier'], name: 'Taycare Medical Limited', address: { streetAddress: 'Unit 2 Royds Close LS12 6LL' } }],
      awards: [{ id: 'a1', status: 'active', suppliers: [{ id: 's1', name: 'Taycare Medical Limited' }] }] }] });
    expect(cf[0]!.winnerAddress).toBe('Unit 2 Royds Close LS12 6LL');
  });

  it('accepts a site only when it names the company and shows the published postcode', async () => {
    const seen: string[] = [];
    setCrawlerFetchForTests(async (u: string) => { seen.push(u);
      if (u === 'https://taycaremedical.co.uk/') return page('<title>Welcome</title><p>Taycare Medical Ltd, Royds Close, Leeds LS12 6LL</p>') as never;
      if (u === 'https://taycaremedical.com/') return page('<title>Taycare Medical</title><p>Something else, no postcode</p>') as never;
      return none as never; });
    expect(await confirmedOwnSite('TAYCARE MEDICAL LIMITED', 'GB', 'Unit 2 Royds Close LS12 6LL')).toBe('https://taycaremedical.co.uk');
    // A different postcode on the page: not this company.
    setCrawlerFetchForTests(async (u: string) => (u.endsWith('.co.uk/') ? page('<p>Taycare Medical, Bristol BS1 4DJ</p>') : none) as never);
    expect(await confirmedOwnSite('TAYCARE MEDICAL LIMITED', 'GB', 'Unit 2 Royds Close LS12 6LL')).toBeNull();
    // No postcode published: the full name must be in the page title.
    setCrawlerFetchForTests(async (u: string) => (u === 'https://acmepipes.com/' ? page('<title>Acme Pipes | Home</title><p>Acme Pipes</p>') : none) as never);
    expect(await confirmedOwnSite('Acme Pipes Inc', 'US', null)).toBe('https://acmepipes.com');
    expect(seen.length).toBeLessThanOrEqual(6);
  });
});

describe('buyer emails: no country over a quarter of the day (23 Dec)', () => {
  it('caps a country at 25% of the daily cap and fills the rest from other countries', async () => {
    expect(countryDailyMax(201)).toBe(51); expect(countryDailyMax(8)).toBe(5);
    setCrawlerFetchForTests(async () => none as never, async () => true);
    await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[20],"enabled":true,"postalAddress":"C-6 Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
    for (let i = 0; i < 30; i++) await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by) VALUES ($1,$2,$1,'US','offices and agencies',$3,$2,'test')`, [`us${i}.com`, `https://us${i}.com`, `info@us${i}.com`]);
    for (const [i, cc] of ['IN', 'KE', 'BR', 'IN', 'KE', 'BR', 'NG', 'NG'].entries()) await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by) VALUES ($1,$2,$1,$3,'offices and agencies',$4,$2,'test')`, [`w${i}.test`, `https://w${i}.test`, cc, `info@w${i}.test`]);
    const r = await buyerOutreach(ctx(new Date('2026-12-23T22:50:00Z')), { discover: false }) as any;
    const by = (await db.query(`SELECT p.country_code, count(*)::int n FROM outreach_log l JOIN buyer_prospects p ON p.id=l.buyer_prospect_id WHERE l.step=0 AND l.status='sent' GROUP BY 1`)).rows;
    const us = by.find((x) => x.country_code === 'US')?.n ?? 0;
    expect(us).toBe(5);                                   // 25% of 20
    expect(r.sent).toBe(13);                              // 5 US + all 8 others; the rest of the US waits for tomorrow
  });
  it('29 Dec: with countryShare 0.4 no country passes 40% of the day once each has its floor of 2', async () => {
    await db.query(`DELETE FROM outreach_log`); sent.length = 0;
    await db.query(`UPDATE buyer_prospects SET status='prospect'`);
    await db.query(`UPDATE system_settings SET value = value || '{"countryShare":0.4}'::jsonb WHERE key='buyer_outreach'`);
    const r = await buyerOutreach(ctx(new Date('2026-12-24T22:50:00Z')), { discover: false }) as any;
    const by = Object.fromEntries((await db.query(`SELECT p.country_code, count(*)::int n FROM outreach_log l JOIN buyer_prospects p ON p.id=l.buyer_prospect_id WHERE l.step=0 AND l.status='sent' GROUP BY 1`)).rows.map((x) => [x.country_code, x.n]));
    const total = Object.values(by).reduce((a: number, b) => a + (b as number), 0) as number;
    expect(total).toBe(r.sent);
    for (const n of Object.values(by)) expect((n as number) <= Math.max(2, 0.4 * total)).toBe(true);
    // Only one country has leads left: it stops at its floor, so no day is all one country.
    await db.query(`DELETE FROM outreach_log`);
    await db.query(`UPDATE buyer_prospects SET status = CASE WHEN country_code='US' THEN 'prospect' ELSE 'contacted' END`);
    const r2 = await buyerOutreach(ctx(new Date('2026-12-25T22:50:00Z')), { discover: false }) as any;
    expect(r2.sent).toBe(2);
    await db.query(`UPDATE system_settings SET value = value - 'countryShare' WHERE key='buyer_outreach'`);
  });
});
