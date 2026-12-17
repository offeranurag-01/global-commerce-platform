/** Free company-contact pipeline (owner 17 Dec 2026 17:49/17:51/17:52 UTC). Requires TEST_DATABASE_URL. No network: fetch is faked. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { robotsAllows, extractRoleEmails, NO_HARVEST, classifyIndustry, findCatalogueLink, crawlCompany, refillCandidates, crawlCandidates, setCrawlerFetchForTests, SOURCE_COUNTRIES, EU } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
let db: pg.Pool;
process.env.CRAWL_DELAY_MS = '0';
const pages: Record<string, { status?: number; body: string }> = {};
const fetched: string[] = [];
const res = (body: string, status = 200, ct = 'text/html') => ({ ok: status < 400, status, text: async () => body, headers: { get: (n: string) => (n === 'content-type' ? ct : null) } });
setCrawlerFetchForTests(async (url) => {
  fetched.push(url);
  if (url.startsWith('https://query.wikidata.org/')) return res(JSON.stringify({ results: { bindings: [
    { item: { value: 'http://www.wikidata.org/entity/Q1' }, name: { value: 'Acme Packaging Inc' }, website: { value: 'https://www.acmepack.example/' }, industry: { value: 'packaging' } },
    { item: { value: 'http://www.wikidata.org/entity/Q2' }, name: { value: 'Delta Textile Mills' }, website: { value: 'https://deltamills.example' }, industry: { value: 'textile manufacturing' } },
    { item: { value: 'http://www.wikidata.org/entity/Q3' }, name: { value: 'Bank Corp' }, website: { value: 'https://bank.example' }, industry: { value: 'banking' } },
    { item: { value: 'http://www.wikidata.org/entity/Q4' }, name: { value: 'Robots Ltd' }, website: { value: 'https://norobots.example' }, industry: { value: 'retail' } },
  ] } }), 200, 'application/sparql-results+json');
  const p = pages[url]; return p ? res(p.body, p.status ?? 200) : res('', 404);
}, async (d) => d !== 'nomx.example');
const ctx = () => { let state: Record<string, unknown> = {}; return { db, env: {}, now: new Date(), runId: 'r', agent: { code: 'A37' }, flags: {}, log: async () => {}, recordCost: async () => {},
  ownerAction: async () => true, enqueueTask: async () => {}, getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never; };

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  pages['https://acmepack.example/'] = { body: '<a href="/catalog">Product catalogue</a> Write to john.smith@acmepack.example' };
  pages['https://acmepack.example/contact'] = { body: 'Purchasing: <a href="mailto:procurement@acmepack.example">procurement@acmepack.example</a> or info@acmepack.example, sales@gmail.com' };
  pages['https://deltamills.example/'] = { body: '<a href="https://deltamills.example/price-list.pdf">Price list</a> export [at] deltamills.example'.replace('export [at] deltamills.example', 'export@deltamills.example') };
  pages['https://norobots.example/robots.txt'] = { body: 'User-agent: *\nDisallow: /' };
  pages['https://norobots.example/'] = { body: 'info@norobots.example' };
});
afterAll(async () => { await db?.end(); });

describe('crawler rules', () => {
  it('robots.txt: honours Disallow for * and our bot, longest rule wins', () => {
    expect(robotsAllows('User-agent: *\nDisallow: /', '/contact')).toBe(false);
    expect(robotsAllows('User-agent: *\nDisallow: /private\nAllow: /private/contact', '/private/contact')).toBe(true);
    expect(robotsAllows('User-agent: Googlebot\nDisallow: /', '/')).toBe(true);
    expect(robotsAllows('User-agent: BuySenseBot\nDisallow: /contact', '/contact')).toBe(false);
  });
  it('keeps role addresses on the company domain only, best first; never personal or free-mail', () => {
    expect(extractRoleEmails('john.smith@acme.example info@acme.example procurement@acme.example sales@gmail.com noreply@acme.example x@other.example', 'acme.example'))
      .toEqual(['procurement@acme.example', 'info@acme.example']);
    expect(extractRoleEmails('sales&#64;acme.example', 'acme.example')).toEqual(['sales@acme.example']);
  });
  it('respects "do not harvest" notices', () => {
    expect(NO_HARVEST.test('Please do not harvest email addresses from this site')).toBe(true);
    expect(NO_HARVEST.test('Unsolicited commercial email is prohibited.')).toBe(true);
    expect(NO_HARVEST.test('Contact our sales team')).toBe(false);
  });
  it('maps industries to our categories and buyer/supplier role; never queues EU', () => {
    expect(classifyIndustry('packaging')).toEqual({ segment: 'packaging buyers', role: 'buyer' });
    expect(classifyIndustry('textile manufacturing')).toEqual({ segment: 'textiles and apparel brands', role: 'supplier' });
    expect(classifyIndustry('banking')).toBeNull();
    expect(SOURCE_COUNTRIES.some((c) => EU.has(c))).toBe(false);
    expect(findCatalogueLink('<a href="/files/price-list.pdf">Download price list</a>', 'https://x.example')).toBe('https://x.example/files/price-list.pdf');
  });
  it('a site that blocks us in robots.txt is skipped; an address without mail servers is not used', async () => {
    expect((await crawlCompany('https://norobots.example')).status).toBe('blocked');
    pages['https://nomx.example/'] = { body: 'info@nomx.example' };
    expect((await crawlCompany('https://nomx.example')).status).toBe('no_email');
  });
});

describe('free pipeline end to end', () => {
  it('Wikidata companies → crawl own site → buyer and supplier prospects (no AI cost)', async () => {
    const c = ctx();
    const r = await refillCandidates(c);
    expect(r).toMatchObject({ added: 3, country: 'US' }); // bank skipped (not our categories)
    const k = await crawlCandidates(c);
    expect(k).toMatchObject({ found: 2, buyers: 1, suppliers: 1 });
    const b = (await db.query(`SELECT host, contact_email, contact_source, segment, discovered_by FROM buyer_prospects`)).rows;
    expect(b).toEqual([{ host: 'acmepack.example', contact_email: 'procurement@acmepack.example', contact_source: 'https://acmepack.example/contact', segment: 'packaging buyers', discovered_by: 'A37-crawl' }]);
    const s = (await db.query(`SELECT host, kind, contact_email, feed_url FROM partner_prospects`)).rows;
    expect(s).toEqual([{ host: 'deltamills.example', kind: 'manufacturer', contact_email: 'export@deltamills.example', feed_url: 'https://deltamills.example/price-list.pdf' }]);
    expect((await db.query(`SELECT status FROM company_candidates WHERE host='norobots.example'`)).rows[0].status).toBe('blocked');
    expect(fetched.every((u) => !/john\.smith/.test(u))).toBe(true);
  });
});
