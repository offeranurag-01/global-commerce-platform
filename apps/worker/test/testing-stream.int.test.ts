/** Testing stream for our testing partner Matestlab (owner 22 Dec 2026: no testing enquiries yet). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, buyerCampaignStats } from '@gacp/db';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';
import { testingFamily, TESTING_SQL_RE } from '../src/handlers/testing-stream.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
let state: Record<string, unknown> = { awardsDay: { contracts_finder: '2026-12-22', world_bank: '2026-12-22', austender: '2026-12-22' } };
const ctx = (now: Date) => ({ db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
  log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
  getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } }) as never;
const add = (host: string, segment: string, sells: string[]) => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, sells, contact_email, contact_source, discovered_by)
  VALUES ($1,$2,$1,'US',$3,$4,$5,$2,'A37-crawl')`, [host, `https://${host}`, segment, sells, `info@${host}`]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('testing stream (owner 22 Dec: no Matestlab enquiries yet)', () => {
  it('matches industries that need testing, and only those', () => {
    expect(testingFamily({ sells: ['fabricated metal products'] })?.id).toBe('metals');
    expect(testingFamily({ sells: ['surgical instruments'] })?.id).toBe('medical');
    expect(testingFamily({ sells: ['medical supplies and other manufactured goods'] })).toBeNull(); // NAICS 339 also covers toys and jewellery
    expect(testingFamily({ segment: 'plastics and rubber products buyers' })?.id).toBe('plastics');
    expect(testingFamily({ sells: ['electrical equipment and appliances'] })?.id).toBe('electrical');
    expect(testingFamily({ sells: ['banking'] })).toBeNull();
    expect(new RegExp(TESTING_SQL_RE, 'i').test('paint and coating manufacturing')).toBe(true);
  });

  it('testing emails go first within the cap, name fitting tests, ask for the part and standard; never to a company written to by hand', async () => {
    await add('bank.example', 'banking buyers', ['banking']);
    await add('metalfab.example', 'general manufacturing', ['fabricated metal products']);
    await add('meddev.example', 'general manufacturing', ['surgical instruments']);
    await add('handsent.example', 'general manufacturing', ['plastics and rubber products']);
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by, status) VALUES ('ceo@handsent.example','Testing offer','A hand-written testing offer for this company.','buyer-hunt thread','sent')`);
    await db.query(`UPDATE system_settings SET value = (value - 'linear' - 'health' - 'rampHeld') || '{"enabled":true,"ramp":[2]}'::jsonb WHERE key='buyer_outreach'`);
    const r = await buyerOutreach(ctx(new Date('2026-12-22T22:30:00Z'))) as any;
    expect(r.sent).toBe(2);
    expect(sent.map((m) => m.to).sort()).toEqual(['info@meddev.example', 'info@metalfab.example']);
    const metal = sent.find((m) => m.to === 'info@metalfab.example');
    expect(metal.subject).toBe('Testing for your metal parts');
    expect(metal.text).toContain('Charpy impact');
    expect(metal.text).not.toMatch(/salt.spray|B117|days|\$|price/i);
    expect(metal.text).toContain('Matestlab');
    expect(metal.text).toMatch(/part or material/);
    expect(metal.text).toContain('/partners/matestlab#quote');
    expect(metal.text).not.toMatch(/2,200|accredited partner labs/);
    expect((await buyerCampaignStats(db)).find((s) => s.campaign === 'testing')).toMatchObject({ prospects: 2, sent: 2 });
  });
});
