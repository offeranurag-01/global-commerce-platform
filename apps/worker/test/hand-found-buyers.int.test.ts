// PR B (chain handover H4, 24 Dec 2026): buyers the deal desk emails by hand are in the system but are never emailed automatically.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests } from '@gacp/db';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';
import { openDemand } from '../src/handlers/supplier-demand.js';
import { likelyBuyers } from '../src/handlers/supplier-welcome.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
const ctx = (now: Date) => {
  let state: Record<string, unknown> = {};
  return { db, env, now, runId: 'r', agent: { code: 'A37' }, flags: {},
    log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
    getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } } as never;
};
const add = (host: string, by: string, level: 'asked' | 'general', status = 'prospect') =>
  db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by, need_level, need_product, need_seen_on, status)
    VALUES ($1,$2,$1,'IN','rice importers','{basmati rice}',$3,$2,$4,$5,$6,current_date,$7) RETURNING id`,
    [host, `https://${host}`, `info@${host}`, by, level, level === 'asked' ? 'basmati rice' : null, status]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('hand-found buyers (deal desk import)', () => {
  it('A37 never sends them a first email or a follow-up; found-by-crawler buyers still get theirs', async () => {
    await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[10],"enabled":true,"postalAddress":"C-6 Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
    await add('hand-asked.example', 'hand-found', 'asked');
    await add('hand-general.example', 'hand-found', 'general');
    await add('crawled.example', 'test', 'general');
    const c = (await add('hand-contacted.example', 'hand-found', 'asked', 'contacted')).rows[0].id;
    // Even with an old automatic email on record, a hand-found buyer is not followed up automatically.
    await db.query(`INSERT INTO outreach_log (buyer_prospect_id, to_email, subject, direction, status, step, sent_at, created_by) VALUES ($1,'info@hand-contacted.example','Hi','out','sent',0, now() - interval '20 days','test')`, [c]);
    await buyerOutreach(ctx(new Date()), { discover: false });
    const to = sent.map((m) => String(m.to));
    expect(to.some((x) => /crawled\.example/.test(x))).toBe(true);
    expect(to.some((x) => /hand-/.test(x))).toBe(false);
  });

  it('their stated needs count as open demand, but their names are never offered to suppliers', async () => {
    const d = await openDemand(db);
    expect(d.some((x) => x.kind === 'asked' && x.item === 'basmati rice')).toBe(true);
    const names = (await likelyBuyers(db, ['rice'])).map((x) => x.name);
    expect(names.some((n) => n.startsWith('hand-'))).toBe(false);
  });
});
