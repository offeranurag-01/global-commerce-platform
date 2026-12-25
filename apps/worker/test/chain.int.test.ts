/** Agents as one chain (owner 23 Dec 2026: "all agents work as a team"). Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed } from '@gacp/db';
import { AGENTS } from '@gacp/core';
import { makeContext } from '../src/context.js';
import { chainGaps, chainLines } from '../src/handlers/chain.js';
import { demandTopics, demandFocus } from '../src/handlers/demand-topics.js';
import { demandTurn } from '../src/handlers/ai.js';
import { HANDLERS } from '../src/handlers/index.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB };
let db: pg.Pool;
const ctx = (code: string) => makeContext(db, AGENTS.find((a) => a.code === code)!, `run-${code}`, env, {} as never);

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
});
afterAll(async () => { await db?.end(); });

describe('team chain', () => {
  it('the Admin market list joins the demand topics after real asks; junk is cleaned', async () => {
    await db.query(`INSERT INTO search_history (query, results) VALUES ('industrial valves', 0)`);
    // Migration 0093 seeds the owner's 23 Dec market list; it is there before anyone sets one in Admin.
    expect(await demandFocus(db)).toEqual(expect.arrayContaining(['rice', 'spices', 'fresh vegetables and fruit', 'fmcg packaged food', 'hair care products']));
    await db.query(`INSERT INTO system_settings (key, value) VALUES ('demand_focus', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ topics: ['Basmati rice', 'spices', 'x', 'Industrial valves', 'steel pipes;\n'] })]);
    expect(await demandFocus(db)).toEqual(['Basmati rice', 'spices', 'Industrial valves', 'steel pipes']);
    const t = await demandTopics(db);
    expect(t[0]).toBe('industrial valves'); // the real search comes first
    expect(t).toEqual(expect.arrayContaining(['Basmati rice', 'spices']));
    expect(t.filter((x) => x.toLowerCase() === 'industrial valves')).toHaveLength(1); // no duplicate from the list
  });

  it('business demand leaves out shop searches and shop requests, and nobody counts our own suppliers as demand', async () => {
    await db.query(`INSERT INTO search_history (query, results) VALUES ('wireless earbuds', 0), ('soccer jersey', 1), ('matestlab', 0), ('Ablefix Solutions', 0)`);
    await db.query(`INSERT INTO suppliers (name) VALUES ('Ablefix Solutions Pvt Ltd') ON CONFLICT DO NOTHING`);
    const req = (kind: string, text: string, i: number) => db.query(`INSERT INTO shopping_requests (email, request_text, terms, max_price, currency_code, confirm_token, stop_token, kind)
      VALUES ($1,$2,'t',10,'USD',$3,$4,$5)`, [`b${i}@example.com`, text, `c-biz-${i}`, `s-biz-${i}`, kind]);
    await req('business', '20 tonnes parboiled rice to Dubai', 1);
    await req('personal', 'birthday gift for father', 2);
    const all = await demandTopics(db, 30);
    expect(all).toEqual(expect.arrayContaining(['wireless earbuds', 'birthday gift for father', '20 tonnes parboiled rice to dubai']));
    expect(all.some((t) => /matestlab|ablefix/i.test(t))).toBe(false);
    const biz = await demandTopics(db, 30, 'business');
    expect(biz[0]).toBe('20 tonnes parboiled rice to dubai');
    expect(biz).toEqual(expect.arrayContaining(['Basmati rice', 'spices'])); // the market list follows the real asks
    expect(biz.some((t) => /earbuds|soccer|birthday|matestlab|ablefix/i.test(t))).toBe(false);
  });

  it('A20 takes a demand topic on odd days only, still one search a day', () => {
    const odd = new Date(86_400_000 * 20001 + 7 * 3_600_000), even = new Date(86_400_000 * 20002 + 7 * 3_600_000);
    expect(demandTurn(even, ['rice'])).toBeNull();
    expect(demandTurn(odd, [])).toBeNull();
    const t = demandTurn(odd, ['rice', 'spices'])!;
    expect(t.topic).toMatch(/rice|spices/);
    expect(t.ask).toContain(`suppliers of "${t.topic}"`);
  });

  it('A01 counts stalled links; a reply we answered and an opt-out are not counted; A60 gets the lines', async () => {
    const b = async (host: string) => (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, status)
      VALUES ($1,$2,$1,'AE','food buyers',$3,$2,'A37','replied') RETURNING id`, [host, `https://${host}`, `info@${host}`])).rows[0].id;
    const inbound = async (host: string, hoursAgo: number) => db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, subject, status, created_by, to_email, body, created_at)
      VALUES ($1,'in','Re: offer','received','A18',$2,'We need rice', now() - make_interval(hours => $3))`, [await b(host), `info@${host}`, hoursAgo]);
    await inbound('waiting.example', 30);
    await inbound('answered.example', 30);
    await db.query(`INSERT INTO owner_outbox (to_email, subject, body, requested_by, status, sent_at) VALUES ('info@answered.example','Re: offer','Thanks, here are three suppliers for rice.','deal desk','sent', now())`);
    await inbound('optout.example', 30);
    await db.query(`INSERT INTO outreach_suppressions (email, reason) VALUES ('info@optout.example','opt_out')`);
    await inbound('fresh.example', 2); // under 24 h: not late yet
    const g = await chainGaps(db);
    expect(g).toMatchObject({ repliesWaiting24h: 1, requestsWithoutFirstAnswer: 0, requestsWithoutQuote72h: 0, ownQuotesWaitingOwner: 0, paidOrdersNotForwarded: 0 });
    const lines = chainLines(g);
    expect(lines[0]).toMatch(/^TEAM CHAIN/);
    expect(lines.join('\n')).toContain('1 replies from buyers or suppliers waiting over 24 h');
    expect(lines.at(-1)).toContain('Basmati rice');
    const out = await HANDLERS.A01!(ctx('A01')) as any;
    expect(out.chainOpen).toBe(1);
    expect(out.priorities[0]).toMatchObject({ priority: 1 });
    expect(out.priorities.some((p: any) => /Chain: 1 replies/.test(p.item))).toBe(true);
  });

  it('A05 and A51 see the business side: demand topics and the quote form', async () => {
    await db.query(`INSERT INTO funnel_daily (day, step, n) VALUES (current_date, 'rfq_form_start', 4), (current_date, 'rfq_submit_ok', 1)`);
    await db.query(`INSERT INTO page_views_daily (day, path, source, views) VALUES (current_date, '/rfq/new', 'meta', 20)`);
    const a51 = await HANDLERS.A51!(ctx('A51')) as any;
    expect(a51.rfqForm28d).toMatchObject({ views: 20, starts: 4, posted: 1, errors: 0, startRate: 0.2, postRate: 0.25 });
    const a05 = await HANDLERS.A05!(ctx('A05')) as any;
    expect(a05.priorities[0]).toContain('Basmati rice');
    expect(a05.priorities[0]).not.toContain('wireless earbuds');
    expect(a05.priorities[1]).toBe('Quote form, 28 days: 20 views, 4 started, 1 posted.');
  });
});
