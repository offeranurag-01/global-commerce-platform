// 23 Dec (owner: "any products any country"): posted buyer requirements from open-licence sources become "asked now" leads (D22d).
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { readFileSync } from 'node:fs';
import { gzipSync } from 'node:zlib';
import { Readable } from 'node:stream';
import { migrate, seed } from '@gacp/db';
import { parseContractsFinderTenders, tenderFromRelease, readRegistryPublication, setRegistryFetchForTests, collectOpenTenders, promoteOpenTenders, REGISTRY_PUBLICATIONS } from '../src/handlers/open-tenders.js';
import { askedEmail } from '../src/handlers/buyer-outreach.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';
import { canEmailCountry } from '@gacp/core';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
const now = new Date('2026-12-23T08:00:00Z');
const ctx = () => { let state: Record<string, unknown> = {};
  return { db, env: {}, now, runId: 'r', agent: { code: 'A37' }, flags: {}, log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never; };
const rel = (o: any = {}) => ({ ocid: o.ocid ?? 'ocds-1', date: '2026-12-20T00:00:00Z',
  tender: { title: o.title ?? 'Supply of school furniture', status: o.status ?? 'active', mainProcurementCategory: 'goods', tenderPeriod: { endDate: o.end ?? '2027-01-20T12:00:00Z' },
    classification: { description: 'Furniture' }, value: { amount: 50000, currency: 'GBP' }, documents: [{ documentType: 'tenderNotice', url: 'https://notices.example.test/1' }] },
  parties: [{ roles: ['buyer'], name: o.buyer ?? 'Leeds City Council', address: { countryName: o.country ?? 'England' }, contactPoint: { email: o.email ?? 'procurement@leeds.gov.uk' } }] });

beforeAll(async () => { db = new pg.Pool({ connectionString: DB }); await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;'); await migrate(db); await seed(db); });
afterAll(async () => { setCrawlerFetchForTests(null); await db?.end(); });

describe('posted buyer requirements (open tenders)', () => {
  it('keeps open tenders closing 3+ days ahead, with the buyer contact from the notice; drops closed ones and portal or free mail', () => {
    expect(tenderFromRelease(rel(), 'x', null, now)).toMatchObject({ country: 'GB', title: 'Supply of school furniture', trade: 'Furniture', contactEmail: 'procurement@leeds.gov.uk', noticeUrl: 'https://notices.example.test/1' });
    expect(tenderFromRelease(rel({ end: '2026-12-24T00:00:00Z' }), 'x', null, now)).toBeNull();
    expect(tenderFromRelease(rel({ status: 'complete' }), 'x', null, now)).toBeNull();
    expect(tenderFromRelease(rel({ email: 'support@multiquote.com' }), 'x', null, now)!.contactEmail).toBeNull();
    expect(tenderFromRelease(rel({ email: 'buyer@gmail.com' }), 'x', null, now)!.contactEmail).toBeNull();
  });

  it('real Contracts Finder tender page (fixture saved 23 Dec): open tenders with buyer email are found', () => {
    const d = JSON.parse(readFileSync(new URL('./fixtures-cf-tenders.json', import.meta.url), 'utf8'));
    const l = parseContractsFinderTenders(d, now);
    expect(l.length).toBeGreaterThan(10);
    expect(l.filter((x) => x.contactEmail).length).toBeGreaterThan(5);
    expect(l.every((x) => x.country === 'GB')).toBe(true);
  });

  it('registry publications are only open-licence ones in countries we email; a gzipped JSON-lines file is read as a stream', async () => {
    expect(REGISTRY_PUBLICATIONS.every((p) => canEmailCountry(p.country))).toBe(true);
    expect(REGISTRY_PUBLICATIONS.some((p) => /NC/.test(p.licence))).toBe(false);
    const lines = [rel({ ocid: 'ng-1', country: 'Nigeria', buyer: 'Taraba State Ministry of Works', email: 'tenders@tarababpp.gov.ng', title: 'Road maintenance equipment' }), rel({ ocid: 'ng-2', status: 'complete' })].map((r) => JSON.stringify({ compiledRelease: r })).join('\n');
    setRegistryFetchForTests(async (u) => (u.includes('/163/') ? Readable.from(gzipSync(lines)) : null));
    const l = await readRegistryPublication(163, 'NG', now);
    expect(l).toHaveLength(1); expect(l[0]).toMatchObject({ source: 'ocp_163', country: 'NG', contactEmail: 'tenders@tarababpp.gov.ng' });
  });

  it('collects, then makes one "asked now" lead per buyer organisation; a tender email offers to bring suppliers, not quotes by a time', async () => {
    setCrawlerFetchForTests(async (u: string) => ({ ok: true, status: 200, text: async () => JSON.stringify({ releases: [rel(), rel({ ocid: 'ocds-2', title: 'Office chairs' }), rel({ ocid: 'ocds-3', email: 'buy@york.gov.uk', buyer: 'City of York' })], links: {} }), headers: { get: () => 'application/json' } }) as never);
    setRegistryFetchForTests(async () => null);
    const c = await collectOpenTenders(ctx(), 2);
    expect(c.contracts_finder_tender).toBe(3);
    expect(await promoteOpenTenders(ctx())).toBe(2); // Leeds once (its 2nd tender skipped), York once
    const leads = (await db.query(`SELECT name, need_level, need_product, tender_id IS NOT NULL t FROM buyer_prospects ORDER BY name`)).rows;
    expect(leads).toEqual([{ name: 'City of York', need_level: 'asked', need_product: 'Supply of school furniture', t: true }, { name: 'Leeds City Council', need_level: 'asked', need_product: 'Supply of school furniture', t: true }]);
    const m = askedEmail('Leeds City Council', { product: 'Supply of school furniture', sourceUrl: 'https://notices.example.test/1', seenOn: '2026-12-20', tender: true }, 0, { rfqButton: 'B', footer: '\n\nF', intro: 'I' });
    expect(m.subject).toBe('More suppliers for your tender: Supply of school furniture');
    expect(m.text).not.toMatch(/bid ourselves/); // owner 31 Dec: our own companies may bid expect(m.text).not.toMatch(/72 hours|within 24/);
  });
});
