/** Worldwide company search (22 Dec 2026: every crawled prospect was in the US). Requires TEST_DATABASE_URL. No network. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { refillCandidates, setCrawlerFetchForTests, WIKIDATA_COUNTRIES, WIKIDATA_PAGE, safeDecode, extractRoleEmails } from '../src/handlers/company-crawler.js';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
process.env.CRAWL_DELAY_MS = '0';
const sent: any[] = [];
const asked: { url: string; ua?: string }[] = [];
let reply: { status: number; retryAfter?: string } = { status: 200 };
let state: Record<string, unknown> = {};
const ctx = (now = new Date('2026-12-22T13:20:00Z')) => ({ db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
  log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
  getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } }) as never;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async (url, init) => {
    asked.push({ url, ua: init?.headers?.['User-Agent'] });
    const country = /P297 "([A-Z]{2})"/.exec(decodeURIComponent(url))?.[1] ?? 'XX';
    const body = JSON.stringify({ results: { bindings: [{ item: { value: `http://www.wikidata.org/entity/Q${country}` }, name: { value: `${country} Foods Ltd` },
      website: { value: `https://foods-${country.toLowerCase()}.example` }, industry: { value: 'food manufacturing' } }] } });
    return { ok: reply.status < 400, status: reply.status, text: async () => body, headers: { get: (n: string) => (n === 'retry-after' ? reply.retryAfter ?? null : 'application/sparql-results+json') } };
  }, async () => true);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('Wikidata refill goes round the world (22 Dec: 97 companies ever, all US)', () => {
  it('skips the US (SAM.gov covers it) and takes one page per country, so each run reaches several countries', async () => {
    expect(WIKIDATA_COUNTRIES).not.toContain('US');
    expect(WIKIDATA_COUNTRIES).not.toContain('PK');
    expect(WIKIDATA_COUNTRIES).not.toContain('DE'); // EU waits for the lawyer
    expect(WIKIDATA_PAGE).toBe(50);
    const r = await refillCandidates(ctx());
    expect(r.countries).toEqual(WIKIDATA_COUNTRIES.slice(0, 3));
    expect(r.added).toBe(3);
    expect(asked.every((a) => /LIMIT 50 /.test(decodeURIComponent(a.url)) && a.ua === 'BuySenseBot/1.0 (+https://buysense.online; info@buysense.online)')).toBe(true);
    const next = await refillCandidates(ctx());
    expect(next.countries).toEqual(WIKIDATA_COUNTRIES.slice(3, 6));
    expect((await db.query(`SELECT wd_done_at IS NOT NULL done, free_source, last_added FROM country_agents WHERE country_code=$1`, [WIKIDATA_COUNTRIES[0]])).rows[0]).toEqual({ done: true, free_source: 'wikidata', last_added: 1 }); // a short page: that country is done for now
    expect((await db.query(`SELECT count(DISTINCT country_code)::int n FROM company_candidates WHERE source='wikidata'`)).rows[0].n).toBe(6);
  });

  it('backs off when the query service asks (429 Retry-After, 403) and makes no query until then', async () => {
    reply = { status: 429, retryAfter: '7200' };
    await expect(refillCandidates(ctx())).rejects.toThrow('wikidata 429');
    expect(state.wdBackoffUntil).toBe('2026-12-22T15:20:00.000Z');
    const before = asked.length;
    expect(await refillCandidates(ctx(new Date('2026-12-22T14:20:00Z')))).toMatchObject({ added: 0, waiting: '2026-12-22T15:20:00.000Z' });
    expect(asked.length).toBe(before);
    reply = { status: 403 };
    await expect(refillCandidates(ctx(new Date('2026-12-22T15:21:00Z')))).rejects.toThrow('wikidata 403');
    expect(state.wdBackoffUntil).toBe('2026-12-22T16:21:00.000Z'); // an hour
    reply = { status: 200 };
    expect((await refillCandidates(ctx(new Date('2026-12-22T16:30:00Z')))).added).toBe(3);
  });

  it('a bad %-escape in a page no longer stops the crawl ("URI malformed", 22 Dec 12:14 UTC)', () => {
    expect(safeDecode('sales%E0@x.example')).toBe('sales%E0@x.example');
    expect(() => extractRoleEmails('mailto:sales%E0@x.example info@x.example', 'x.example')).not.toThrow();
  });
});

describe('send queue: other countries get their turn while buyers are held (coordinator 22 Dec)', () => {
  it('a new Indian prospect is emailed in the same run as the oldest US ones, not after the whole US queue', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"postalAddress":"C-6 Vibhuti Khand, Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
    for (let i = 0; i < 40; i++) await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, created_at)
      VALUES ($1,$2,$1,'US','office supplies buyers',$3,$2,'A37-crawl', now() - interval '2 days')`, [`us${i}.example`, `https://us${i}.example`, `info@us${i}.example`]);
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by)
      VALUES ('in1.example','https://in1.example','in1.example','IN','office supplies buyers','info@in1.example','https://in1.example','A37-crawl')`);
    const r = await buyerOutreach(ctx(new Date('2026-12-22T20:05:00Z')), { discover: false }) as any;
    expect(r.sent).toBeGreaterThanOrEqual(2);
    // Sends go in queue order: one per country in turn, so India is second, not 41st.
    expect(sent.map((m) => String(m.to)).indexOf('info@in1.example')).toBe(1);
  });
});

describe('one agent per country (owner 22 Dec 16:10 UTC)', () => {
  it('every emailable country has its own agent; the US uses SAM.gov; a country with no free companies is marked for the paid search', async () => {
    const { ensureCountryAgents } = await import('../src/handlers/company-crawler.js');
    const { paidCountryAgents } = await import('../src/handlers/ai.js');
    const { OUTREACH_EMAIL_COUNTRIES } = await import('@gacp/core');
    await ensureCountryAgents(db);
    expect((await db.query(`SELECT count(*)::int n FROM country_agents`)).rows[0].n).toBe(OUTREACH_EMAIL_COUNTRIES.length);
    expect((await db.query(`SELECT free_source FROM country_agents WHERE country_code='US'`)).rows[0].free_source).toBe('sam');
    // A country whose first Wikidata page is empty: no free source there.
    await db.query(`UPDATE country_agents SET free_source='none', wd_done_at=now() WHERE country_code='TV'`);
    const paid = await paidCountryAgents(db);
    expect(paid!.codes).toHaveLength(5);
    expect(paid!.codes[0]).toBe('TV'); // countries without a free source get the paid search first
    expect(paid!.codes).not.toContain('US');
    expect(paid!.sector.length).toBeGreaterThan(3);
  });

  it('each run takes the countries whose turn is oldest, so all 194 Wikidata countries are reached in a day', async () => {
    const { WIKIDATA_COUNTRIES } = await import('../src/handlers/company-crawler.js');
    await db.query(`UPDATE country_agents SET last_run_at=NULL, wd_done_at=NULL, wd_offset=0`);
    await db.query(`DELETE FROM company_candidates WHERE source='wikidata'`);
    state = {}; reply = { status: 200 };
    const seen = new Set<string>();
    // 24 h: 24 runs x 3 pages at :20 plus 72 runs x 2 pages = 216 turns.
    for (let h = 0; h < 24; h++) for (const [m, pages] of [[5, 2], [20, 3], [35, 2], [50, 2]] as const) {
      const r = await refillCandidates(ctx(new Date(Date.UTC(2026, 11, 23, h, m))), 100_000, pages);
      for (const c of r.countries ?? []) seen.add(c);
      await db.query(`UPDATE country_agents SET wd_done_at=NULL`); // keep every country searchable in the test
    }
    expect(seen.size).toBe(WIKIDATA_COUNTRIES.length);
  }, 120_000);
});
