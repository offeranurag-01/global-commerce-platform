// 25 Dec 2026: companies a thread writes to by hand are held: no automatic first email or follow-up from any stream,
// while the owner outbox ("Send email from info@") still sends to them.
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, sendOwnerOutbox } from '@gacp/db';
import { notHeldEmailSql, notHeldHostSql } from '@gacp/core';
import { buyerOutreach } from '../src/handlers/buyer-outreach.js';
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
const add = (host: string, email: string, status = 'prospect') =>
  db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, needs, contact_email, contact_source, discovered_by, need_level, status)
    VALUES ($1,$2,$1,'IN','rice importers','{basmati rice}',$3,$2,'test','general',$4) RETURNING id`, [host, `https://${host}`, email, status]);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setCrawlerFetchForTests(async () => ({ ok: false, status: 503, text: async () => '' }), async () => false);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { await db?.end(); });

describe('outreach holds', () => {
  it('match an address, its domain and subdomains, and stop when the date has passed', async () => {
    await db.query(`INSERT INTO outreach_holds (target, reason, held_until) VALUES ('held.example','MATEST by hand',NULL), ('one@freemail.example','MATEST by hand',NULL),
      ('old.example','expired', current_date - 1)`);
    const q = async (e: string) => (await db.query(`SELECT ${notHeldEmailSql('$1')} ok`, [e])).rows[0].ok as boolean;
    expect(await q('info@held.example')).toBe(false);
    expect(await q('Sales@UK.Held.Example')).toBe(false);
    expect(await q('one@freemail.example')).toBe(false);
    expect(await q('two@freemail.example')).toBe(true);
    expect(await q('info@notheld.example')).toBe(true);
    expect(await q('info@old.example')).toBe(true);
    const h = async (x: string) => (await db.query(`SELECT ${notHeldHostSql('$1')} ok`, [x])).rows[0].ok as boolean;
    expect(await h('www.held.example')).toBe(false);
    expect(await h('freemail.example')).toBe(true);
  });

  it('A37 sends neither a first email nor a follow-up to a held company; others still get theirs', async () => {
    await db.query(`UPDATE system_settings SET value = (value - 'linear') || '{"ramp":[10],"enabled":true,"postalAddress":"C-6 Lucknow"}'::jsonb WHERE key='buyer_outreach'`);
    await add('held.example', 'info@held.example');
    await add('freemail.example', 'one@freemail.example');
    await add('open.example', 'info@open.example');
    const c = (await add('sub.held.example', 'buy@sub.held.example', 'contacted')).rows[0].id;
    await db.query(`INSERT INTO outreach_log (buyer_prospect_id, to_email, subject, direction, status, step, sent_at, created_by) VALUES ($1,'buy@sub.held.example','Hi','out','sent',0, now() - interval '20 days','test')`, [c]);
    await buyerOutreach(ctx(new Date()), { discover: false });
    const to = sent.map((m) => String(m.to));
    expect(to.some((x) => /open\.example/.test(x))).toBe(true);
    expect(to.some((x) => /held\.example|one@freemail/.test(x))).toBe(false);
  });

  it('the owner outbox still sends to a held company', async () => {
    sent.length = 0;
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by) VALUES ('info@held.example','Testing services','Hello, we test toys for safety.','test')`);
    await sendOwnerOutbox(db, env as never, 5);
    expect(sent.map((m) => String(m.to)).some((x) => /info@held\.example/.test(x))).toBe(true);
  });
});
