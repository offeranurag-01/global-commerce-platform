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
    expect((state.wdOffsets as Record<string, number>)[WIKIDATA_COUNTRIES[0]!]).toBe(-1); // a short page means that country is done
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
