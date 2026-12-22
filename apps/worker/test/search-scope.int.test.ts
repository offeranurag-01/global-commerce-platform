/** Owner 22 Dec 13:46 UTC (repeated): never a 2-3 country search; all products and trades except hazardous ones. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { OUTREACH_EMAIL_COUNTRIES, excludedTrade } from '@gacp/core';
import { buyerOutreach, loadBuyerSettings } from '../src/handlers/buyer-outreach.js';
import { REGIONS } from '../src/handlers/ai.js';
import { saveCrawlResult, setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';
import { searchSpread } from '../src/handlers/procurement.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
let state: Record<string, unknown> = {};
const ctx = (now: Date) => ({ db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {}, log: async () => {}, recordCost: async () => {},
  ownerAction: async () => true, enqueueTask: async () => {}, getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } }) as never;
const add = (host: string, country: string, segment: string, sells: string[] = []) => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, sells, contact_email, contact_source, discovered_by)
  VALUES ($1,$2,$1,$3,$4,$5,$6,$2,'A37-crawl')`, [host, `https://${host}`, country, segment, sells, `info@${host}`]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => true);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('one shared scope rule for every buyer, supplier and consultant search', () => {
  it('excluded trades: words and registry codes; ordinary trades (and banks as buyers) are not excluded', () => {
    expect(excludedTrade('Small arms ammunition manufacturing')).toBe('arms and ammunition');
    expect(excludedTrade('NAICS 332994, VA')).toBe('arms and ammunition');
    expect(excludedTrade('Fireworks and pyrotechnics wholesale')).toBe('explosives and fireworks');
    expect(excludedTrade('NAICS 312230')).toBe('tobacco');
    expect(excludedTrade('E-cigarettes and vapes')).toBe('tobacco');
    expect(excludedTrade('Uranium mining')).toBe('radioactive materials');
    expect(excludedTrade('ivory carvings')).toBe('CITES-protected wildlife');
    for (const ok of ['fresh fruit and vegetables', 'furniture', 'spray guns and paint equipment', 'banking', 'NAICS 332710, OH', 'moringa powder', 'software'])
      expect(excludedTrade(ok)).toBeNull();
  });

  it('buyer outreach always uses the shared country rule, even if an old short list is stored in settings', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"countries":["US","GB","AU"],"postalAddress":"C-6 Vibhuti Khand, Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
    const s = await loadBuyerSettings(db);
    expect(s!.countries).toEqual(OUTREACH_EMAIL_COUNTRIES);
    expect(s!.countries.length).toBeGreaterThan(150);
    expect(s!.countries).not.toContain('PK');
  });

  it('the supplier search goes round every emailable country, not 12 fixed regions', () => {
    expect(REGIONS.length).toBe(OUTREACH_EMAIL_COUNTRIES.length);
    expect(REGIONS).toContain('Kenya'); expect(REGIONS).toContain('India'); expect(REGIONS).not.toContain('Germany'); // EU waits for the lawyer
    expect(REGIONS).not.toContain('Pakistan');
  });

  it('a company in an excluded trade is never emailed and never becomes a prospect', async () => {
    await add('ammo.example', 'US', 'general manufacturing', ['small arms ammunition']);
    await add('fruit.example', 'IN', 'fresh fruit and vegetables', ['fresh fruit and vegetables']);
    const r = await buyerOutreach(ctx(new Date('2026-12-22T22:50:00Z')), { discover: false }) as any;
    expect(r.skippedExcludedTrade).toBe(1);
    expect(sent.map((m) => m.to)).toContain('info@fruit.example');
    expect(sent.map((m) => m.to)).not.toContain('info@ammo.example');
    expect((await db.query(`SELECT status FROM buyer_prospects WHERE host='ammo.example'`)).rows[0].status).toBe('not_suitable');
    const c = (await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment)
      VALUES ('sam','X1','Boom Co','https://boom.example','boom.example','US','NAICS 325920, TX','supplier','general manufacturing') RETURNING *`)).rows[0];
    expect(await saveCrawlResult(db, c, { status: 'found', email: 'sales@boom.example', page: 'https://boom.example/contact' } as never)).toBeNull();
    expect((await db.query(`SELECT status, note FROM company_candidates WHERE id=$1`, [c.id])).rows[0]).toEqual({ status: 'skipped', note: 'excluded trade: explosives and fireworks' });
    expect((await db.query(`SELECT count(*)::int n FROM partner_prospects WHERE host='boom.example'`)).rows[0].n).toBe(0);
  });

  it('the daily report counts countries and trades searched and emailed, and warns when one country is over half', async () => {
    const from = new Date(Date.now() - 3600_000), to = new Date(Date.now() + 3600_000);
    for (let i = 0; i < 25; i++) await db.query(`INSERT INTO company_candidates (source, external_id, name, website, host, country_code, industry, role, segment, checked_at, status)
      VALUES ('sam',$1,$1,$2,$1,'US','NAICS 332710, OH','supplier','general manufacturing', now(), 'no_email')`, [`us${i}.example`, `https://us${i}.example`]);
    const r = await searchSpread(db, from, to);
    expect(r.data.searched.top).toBe('US');
    expect(r.data.searched.countries).toBeGreaterThanOrEqual(2);
    expect(r.data.emailed.countries).toBe(1); // fruit.example (IN)
    expect(r.data.warning).toBe(true);
    expect(r.line).toMatch(/^  13\. Countries and trades .*searched \d+ countries and \d+ trades \(top US \d+%\).*WARNING: one country is over half of yesterday's search/);
  });
});
