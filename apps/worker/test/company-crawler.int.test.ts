/** Free company-contact pipeline (owner 17 Dec 2026 17:49/17:51/17:52 UTC). Requires TEST_DATABASE_URL. No network: fetch is faked. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { robotsAllows, extractRoleEmails, NO_HARVEST, classifyIndustry, saveCrawlResult, findCatalogueLink, crawlCompany, refillCandidates, crawlCandidates, setCrawlerFetchForTests, SOURCE_COUNTRIES, EU } from '../src/handlers/company-crawler.js';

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
  it('maps industries to our categories and buyer/supplier role; never Pakistan or sanctioned countries, EU only after emailable countries', () => {
    expect(classifyIndustry('packaging')).toEqual({ segment: 'packaging buyers', role: 'buyer' });
    expect(classifyIndustry('textile manufacturing')).toEqual({ segment: 'textiles and apparel brands', role: 'supplier' });
    expect(classifyIndustry('banking')).toEqual({ segment: 'banking', role: 'buyer' }); // 21 Dec: any industry is a possible buyer
    // 23 Dec (owner: sales agents in every country): agents, forwarders and trading houses are partners, not buyers.
    for (const i of ['freight forwarding', 'customs brokerage', 'logistics', 'trading company', 'import and export', 'trade', 'sales agency', 'Wholesale Trade Agents and Brokers'])
      expect(classifyIndustry(i)).toEqual({ segment: 'sales agents and trade partners', role: 'partner' });
    expect(classifyIndustry('trade fair organiser')?.role).not.toBe('partner');
    expect(SOURCE_COUNTRIES).not.toContain('PK'); expect(SOURCE_COUNTRIES).not.toContain('RU');
    expect(Math.min(...SOURCE_COUNTRIES.map((c, i) => (EU.has(c) ? i : Infinity)))).toBeGreaterThan(SOURCE_COUNTRIES.indexOf('NG'));
    expect(findCatalogueLink('<a href="/files/price-list.pdf">Download price list</a>', 'https://x.example')).toBe('https://x.example/files/price-list.pdf');
  });
  it('follows the site\'s own contact/procurement links from the home page (21 Dec: contact discovery is the bottleneck)', async () => {
    const { contactLinks } = await import('../src/handlers/company-crawler.js');
    expect(contactLinks('<a href="/pages/contact-us">Contact</a><a href="https://other.example/contact">x</a><a href="/company/procurement">Suppliers</a><a href="/blog">Blog</a><a href="/brochure.pdf">contact</a>', 'https://linky.example'))
      .toEqual(['/pages/contact-us', '/company/procurement']);
    pages['https://linky.example/'] = { body: '<a href="/pages/get-in-touch">Get in touch</a>' };
    pages['https://linky.example/pages/get-in-touch'] = { body: 'Write to sales@linky.example' };
    expect(await crawlCompany('https://linky.example')).toMatchObject({ status: 'found', email: 'sales@linky.example', page: 'https://linky.example/pages/get-in-touch' });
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
    expect(r).toMatchObject({ added: 4, country: 'IN' }); // 22 Dec: Wikidata skips the US (SAM.gov covers it) // 21 Dec: the bank is kept too (any industry is a possible buyer)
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

describe('partners from the free finder (owner 23 Dec: sales agents per country)', () => {
  it('a crawled forwarder or trading house becomes a channel partner lead, never a buyer', async () => {
    const c = { id: 999001, name: 'Lagos Freight Ltd', website: 'https://lagosfreight.example', host: 'lagosfreight.example', country_code: 'NG', industry: 'freight forwarding', role: 'partner', segment: 'sales agents and trade partners', source: 'wikidata', external_id: 'Q1' };
    const saved = await saveCrawlResult(db as never, c, { status: 'found', email: 'sales@lagosfreight.example', page: 'https://lagosfreight.example/contact' } as never);
    expect(saved).toBe('partner');
    const b = (await db.query(`SELECT audience, country_code, contact_email, discovered_by FROM buyer_prospects WHERE host='lagosfreight.example'`)).rows;
    expect(b).toEqual([{ audience: 'channel_partner', country_code: 'NG', contact_email: 'sales@lagosfreight.example', discovered_by: 'A37-crawl' }]);
  });
});

describe('SAM.gov public extract (owner 18 Dec 2026: more free, allowed supplier sources)', () => {
  it('keeps active US companies with their own website in our NAICS categories; skips government, social pages and services', async () => {
    // @ts-expect-error plain ESM script without types
    const { parseSamLine, classifyNaics } = await import('../../../scripts/sam-import.mjs');
    const line = (o: Record<number, string>) => { const f = Array(40).fill(''); Object.assign(f, { 5: 'A', 21: 'USA', ...o }); return f.join('|'); };
    expect(parseSamLine(line({ 0: 'U1', 11: 'BOX MAKERS LLC', 18: 'OH', 26: 'www.boxmakers.example', 32: '322211', 34: '322211~424130' })))
      .toMatchObject({ uei: 'U1', host: 'boxmakers.example', role: 'supplier', segment: 'packaging buyers', priority: 0 });
    expect(parseSamLine(line({ 0: 'U2', 11: 'X', 26: 'https://www.facebook.com/x', 32: '322211' }))).toBeNull();
    expect(parseSamLine(line({ 0: 'U3', 11: 'X', 26: 'city.example.gov', 32: '332710' }))).toBeNull();
    expect(parseSamLine(line({ 0: 'U4', 11: 'X', 26: 'consult.example', 32: '541611', 34: '541611' }))).toBeNull();
    expect(parseSamLine(line({ 0: 'U5', 5: 'E', 11: 'X', 26: 'expired.example', 32: '322211' }))).toBeNull();
    expect(parseSamLine(line({ 0: 'U6', 21: 'CAN', 11: 'X', 26: 'canada.example', 32: '322211' }))).toBeNull();
    expect(parseSamLine('BOF PUBLIC 20261206 20261206 0000001 0000001')).toBeNull();
    expect(classifyNaics('315990')).toMatchObject({ role: 'supplier', segment: 'textiles and apparel brands' });
    expect(classifyNaics('423610')).toMatchObject({ role: 'supplier', segment: 'solar and electrical contractors and distributors' });
    expect(classifyNaics('449110')).toMatchObject({ role: 'buyer', segment: 'home and gift retailers' });
    // 21 Dec: more buyer kinds (the first import had 30,000 suppliers and no buyers).
    expect(classifyNaics('722515')).toMatchObject({ role: 'buyer', segment: 'packaging buyers' });
    expect(classifyNaics('445110')).toMatchObject({ role: 'buyer', segment: 'grocery and natural food retailers' });
    expect(classifyNaics('456191')).toMatchObject({ role: 'buyer', segment: 'health and natural products retailers' });
    expect(classifyNaics('541512')).toMatchObject({ role: 'buyer', segment: 'IT hardware buyers' });
    expect(classifyNaics('236220')).toMatchObject({ role: 'buyer', segment: 'MRO and industrial supplies buyers' });
  });

  it('buyers and suppliers take turns in the crawl, so a supplier-only queue never hides buyers (21 Dec)', async () => {
    await db.query(`UPDATE company_candidates SET status='skipped' WHERE status='queued'`);
    for (let i = 0; i < 20; i++) await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
      VALUES ('sam',$1,$2,$3,$4,'US','NAICS 322211','supplier','packaging buyers')`, [`T${i}`, `Supplier ${i}`, `https://sup${i}.example`, `sup${i}.example`]);
    await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
      VALUES ('sam','TB1','Corner Cafe','https://cafe1.example','cafe1.example','US','NAICS 722515','buyer','packaging buyers')`);
    pages['https://cafe1.example/'] = { body: 'Orders: orders@cafe1.example' };
    const k = await crawlCandidates(ctx(), 4, 60_000, 2);
    expect(k.crawled).toBe(4);
    expect(k.buyers).toBe(1);
    expect((await db.query(`SELECT discovered_by, segment FROM buyer_prospects WHERE host='cafe1.example'`)).rows[0]).toMatchObject({ discovered_by: 'A37-crawl', segment: 'packaging buyers' });
  });

  it('a big SAM queue does not stop the worldwide Wikidata refill; sources take turns; evidence links to SAM.gov', async () => {
    await db.query(`UPDATE company_candidates SET status='skipped' WHERE status='queued'`);
    for (let i = 0; i < 400; i++) await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
      VALUES ('sam',$1,$2,$3,$4,'US','NAICS 322211, OH','supplier','packaging buyers')`, [`S${i}`, `Sam Co ${i}`, `https://sam${i}.example`, `sam${i}.example`]);
    pages['https://sam0.example/'] = { body: 'Sales: sales@sam0.example' };
    const c = ctx();
    expect((await refillCandidates(c)).country).toBeDefined(); // Wikidata still refills although 400 SAM rows are queued
    await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
      VALUES ('wikidata','Q99','Worldwide Mills','https://worldmills.example','worldmills.example','IN','textile','supplier','textiles and apparel brands')`);
    const k = await crawlCandidates(c, 4);
    expect(k.crawled).toBe(4);
    const checked = (await db.query(`SELECT source FROM company_candidates WHERE checked_at IS NOT NULL AND status <> 'skipped' AND external_id <> ALL('{Q1,Q2,Q4}')`)).rows.map((r) => r.source);
    expect(checked).toContain('sam'); expect(checked).toContain('wikidata');
    expect((await db.query(`SELECT source_url FROM partner_prospects WHERE host='sam0.example'`)).rows[0].source_url).toBe('https://sam.gov/entity/S0/coreData');
  });
});
