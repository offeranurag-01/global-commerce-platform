/** Outreach volume (22 Dec 2026: 18 buyer + 23 supplier emails against 600/200). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, smtpConfig } from '@gacp/db';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';
import { sendRunsLeft, domainAcceptsMail, setMxLookupForTests } from '../src/handlers/ramp.js';
import { a37AiShare, awardsWaiting, AWARD_LOOKUP_RESERVE_USD } from '../src/handlers/ai-share.js';
import { setCrawlerFetchForTests } from '../src/handlers/company-crawler.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online' };
let db: pg.Pool;
const sent: any[] = [];
let state: Record<string, unknown> = { awardsDay: { contracts_finder: '2026-12-22', world_bank: '2026-12-22', austender: '2026-12-22' } };
const ctx = (now: Date, e: Record<string, string> = env) => ({ db, env: e, now, runId: 'r', agent: { code: 'A37' }, flags: {},
  log: async () => {}, recordCost: async () => {}, ownerAction: async () => true, enqueueTask: async () => {},
  getState: async () => state, setState: async (p: Record<string, unknown>) => { state = { ...state, ...p }; } }) as never;
const add = (host: string) => db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by)
  VALUES ($1,$2,$1,'US','office supplies buyers',$3,$2,'A37-crawl')`, [host, `https://${host}`, `info@${host}`]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`UPDATE system_settings SET value = value || '{"enabled":true,"postalAddress":"C-6 Vibhuti Khand, Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('outreach volume fixes (22 Dec)', () => {
  it('the mail layer allows the mailbox\'s 1,000 a day by default (was 300)', () => {
    expect(smtpConfig(env)!.dailyLimit).toBe(1000);
    expect(smtpConfig({ ...env, MAIL_DAILY_LIMIT: '500' })!.dailyLimit).toBe(500);
  });

  it('sending is paced over every 15-minute run from 06:00 to 22:59 UTC', () => {
    expect(sendRunsLeft(new Date('2026-12-22T06:05:00Z'))).toBe(68);
    expect(sendRunsLeft(new Date('2026-12-22T13:20:00Z'))).toBe(39);
    expect(sendRunsLeft(new Date('2026-12-22T22:50:00Z'))).toBe(1);
  });

  it('when the mailbox limit is reached nothing is lost: the prospect keeps its turn and the run stops', async () => {
    for (const h of ['a1.example', 'a2.example', 'a3.example']) await add(h);
    const at = new Date('2026-12-22T22:50:00Z');
    const r = await buyerOutreach(ctx(at, { ...env, MAIL_DAILY_LIMIT: '1' }), { discover: false }) as any;
    expect(r.sent).toBe(1);
    expect((await db.query(`SELECT count(*)::int n FROM outreach_log WHERE direction='out' AND status <> 'sent'`)).rows[0].n).toBe(0); // no "failed" prospect
    const again = await buyerOutreach(ctx(at), { discover: false }) as any;
    expect(again.sent).toBe(2);
  });

  it('a first email goes only to a domain that accepts mail; dead domains are set aside', async () => {
    setMxLookupForTests(async (d) => d !== 'dead.example');
    expect(await domainAcceptsMail('info@dead.example')).toBe(false);
    expect(await domainAcceptsMail('info@live.example')).toBe(true);
    await db.query(`UPDATE system_settings SET value = value - 'rampHeld' WHERE key='buyer_outreach'`);
    await add('dead.example'); await add('live.example');
    const r = await buyerOutreach(ctx(new Date('2026-12-23T22:50:00Z')), { discover: false }) as any;
    expect(r.skippedNoMailDomain).toBe(1);
    expect((await db.query(`SELECT status FROM buyer_prospects WHERE host='dead.example'`)).rows[0].status).toBe('not_suitable');
    expect(sent.some((m) => m.to === 'info@live.example')).toBe(true);
    expect(sent.some((m) => m.to === 'info@dead.example')).toBe(false);
    setMxLookupForTests(async (d) => !/\.invalid$/.test(d));
  });

  it('migration 0077 gives back the turn of prospects whose email hit the old 300 limit', async () => {
    const p = (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by)
      VALUES ('Lost','https://lost.example','lost.example','US','x','info@lost.example','https://lost.example','A37-crawl') RETURNING id`)).rows[0].id;
    const l = (await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, subject, status, created_by, to_email, step) VALUES ($1,'out','s','failed','A37','info@lost.example',0) RETURNING id`, [p])).rows[0].id;
    await db.query(`INSERT INTO email_log (kind, to_email, subject, status, error, related_id) VALUES ('buyer_outreach','info@lost.example','s','skipped','daily send limit reached',$1)`, [l]);
    const sql = (await import('node:fs')).readFileSync(new URL('../../../packages/db/migrations/0077_mail_limit_requeue.sql', import.meta.url), 'utf8');
    await db.query(sql);
    expect((await db.query(`SELECT count(*)::int n FROM outreach_log WHERE id=$1`, [l])).rows[0].n).toBe(0);
  });

  it('contract winners waiting keep part of A37\'s AI share for their lookup', async () => {
    await db.query(`INSERT INTO agent_costs (agent_code, provider, model, input_tokens, output_tokens, cost_usd) VALUES ('A37','anthropic','m',1,1,0.40)`);
    const share = (await a37AiShare(ctx(new Date()))).share;
    expect(share).toBeGreaterThan(0.40 + 0.01);
    expect(await awardsWaiting(db)).toBe(false);
    await db.query(`INSERT INTO contract_awards (source, external_id, winner_name, title, category, status) VALUES ('contracts_finder','x1','Saltworks Ltd','Salt','goods','new')`);
    expect(await awardsWaiting(db)).toBe(true);
    const routine = await a37AiShare(ctx(new Date()), true);
    expect(routine.room).toBe(0.40 < share - AWARD_LOOKUP_RESERVE_USD);
    expect((await a37AiShare(ctx(new Date()))).room).toBe(true); // the award lookup itself may use the reserve
  });
});
