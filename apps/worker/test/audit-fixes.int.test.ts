/** 23 Dec buyer email audit fixes (D22i): wrong labels, local-service tenders, follow-ups held. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { excludedTrade } from '@gacp/core';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';
import { testingFamily } from '../src/handlers/testing-stream.js';
import { localServiceTender } from '../src/handlers/open-tenders.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
let state: Record<string, unknown> = { awardsDay: { contracts_finder: '2026-12-30', world_bank: '2026-12-30', austender: '2026-12-30' } };
const ctx = (now: Date) => ({ db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
  log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
  getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } }) as never;

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('D22i audit fixes', () => {
  it('testing is only offered to companies that make things', () => {
    expect(testingFamily({ segment: 'home and gift retailers', sells: ['electrical apparatus wholesale'] })).toBeNull();
    expect(testingFamily({ segment: 'electronics components buyers', sells: ['electronic parts distributors'] })).toBeNull();
    expect(testingFamily({ segment: 'electrical equipment and electronic components buyers', sells: ['circuit board manufacturing'] })?.id).toBe('electrical');
    expect(testingFamily({ segment: 'metallurgy' })?.id).toBe('metals');
  });
  it('a company named "... Arms" is an excluded trade; ordinary words are not', () => {
    expect(excludedTrade('OPTIMUS ARMS LLC home and gift retailers')).toBe('arms and ammunition');
    expect(excludedTrade('Smith Gunsmith')).toBe('arms and ammunition');
    expect(excludedTrade('Robotic arms for packaging lines')).toBeNull();
    expect(excludedTrade('The Kings Arms pub supplies')).toBeNull();
  });
  it('tenders for local services and works are skipped; goods and equipment stay', () => {
    for (const t of ['Emptying of Town Council owned litter and dog waste bins', 'Taxi and MPV (1-8 seats) Passenger Assistant', 'Decent Homes Programme - Electrical Rewires',
      'Mixed Glass Recycling Collection Service', 'Nature Towns and Cities Study on the Economic Value of Nature', 'M6 Lune Gorge - Structural Investigation Works (SI)'])
      expect(localServiceTender({ title: t })).toBe(true);
    for (const t of ['Uniform Trousers BCH', 'Reinforcement Fabricator - Heads', 'Audio and Visual Equipment for City Hall', 'Rapid Thermal Processor', 'Communication Equipment'])
      expect(localServiceTender({ title: t })).toBe(false);
  });

  it('follow-ups are held for wrongly targeted first emails; the right ones still go', async () => {
    await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"ramp":[50],"postalAddress":"C-6 Lohia Path, Lucknow"}'::jsonb - 'linear' WHERE key='buyer_outreach'`);
    const add = (host: string, name: string, segment: string, sells: string[], extra: Record<string, unknown> = {}) => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, sells, contact_email, contact_source, discovered_by, status, need_level, need_product, tender_id)
      VALUES ($1,$2,$3,'GB',$4,$5,$6,$2,'t','contacted',$7,$8,$9) RETURNING id`, [name, `https://${host}`, host, segment, sells, `info@${host}`, extra.need_level ?? 'general', extra.need_product ?? null, extra.tender_id ?? null]);
    const tender = (await db.query(`INSERT INTO open_tenders (source, external_id, country_code, title, closes_at) VALUES ('t','x1','GB','Emptying of litter bins', now() + interval '20 days') RETURNING id`)).rows[0].id;
    const ids = {
      retailer: (await add('blinds.example', 'Southeast Window Coverings', 'home and gift retailers', ['electrical apparatus wholesale'])).rows[0].id,
      arms: (await add('optimus.example', 'OPTIMUS ARMS LLC', 'home and gift retailers', [])).rows[0].id,
      bins: (await add('council.example', 'Seaford Town Council', 'public tenders', [], { need_level: 'asked', need_product: 'Emptying of litter bins', tender_id: tender })).rows[0].id,
      maker: (await add('pcb.example', 'PCB Works', 'electrical equipment and electronic components buyers', ['circuit board manufacturing'])).rows[0].id,
      office: (await add('office.example', 'Office Co', 'IT hardware buyers', [])).rows[0].id,
    };
    const first = (id: string, campaign: string) => db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, subject, body, status, created_by, to_email, step, campaign, sent_at)
      VALUES ($1,'out','s','b','sent','A37','x',0,$2, now() - interval '8 days')`, [id, campaign]);
    await first(ids.retailer, 'testing'); await first(ids.arms, 'ab-items'); await first(ids.bins, 'asked'); await first(ids.maker, 'testing'); await first(ids.office, 'ab-items');
    sent.length = 0;
    const r = await buyerOutreach(ctx(new Date('2026-12-30T12:00:00Z')), { discover: false }) as any;
    expect(r.heldFollowUps).toBe(3);
    const to = sent.filter((m) => /^Re:/.test(m.subject)).map((m) => m.to).sort();
    expect(to).toEqual(['info@office.example', 'info@pcb.example']);
    const st = (await db.query(`SELECT host, status FROM buyer_prospects WHERE host IN ('blinds.example','optimus.example','council.example') ORDER BY host`)).rows.map((x) => x.status);
    expect(st).toEqual(['not_suitable', 'not_suitable', 'not_suitable']);
  });
});
