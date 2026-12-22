/** Demand first (22 Dec 2026): a genuine buyer reply naming a product gets one supplier search, max 10 a day, inside the AI cap. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setMailTransportForTests, setLlmClientForTests, llmComplete, llmSpentToday, LlmBudgetError } from '@gacp/db';
import { TRADE_SECTORS } from '@gacp/core';
import { replySkipReason, queueReplySearches, runReplySearches, respondingSectors } from '../src/handlers/reply-supplier-search.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, SMTP_HOST: 'smtp.example.test', SMTP_USER: 'info@buysense.test', SMTP_PASSWORD: 'x', APP_ENCRYPTION_KEY: 'k', SITE_URL: 'https://buysense.online', LLM_API_KEY: 'test', OWNER_REPORT_EMAIL: 'owner@example.test' };
const RUN = '00000000-0000-4000-8000-000000000002';
let db: pg.Pool;
const sent: any[] = []; let calls = 0;
const ctx = () => ({ db, env, now: new Date(), runId: RUN, agent: { code: 'A18' }, flags: {}, log: async () => {}, recordCost: async () => {}, ownerAction: async () => true,
  enqueueTask: async () => {}, getState: async () => ({}), setState: async () => {} }) as never;
const llm = (text: string, searches = 3) => setLlmClientForTests(() => ({ beta: { messages: { create: async () => { calls++; return { model: 'claude-opus-5-5', stop_reason: 'end_turn',
  content: [{ type: 'text', text }, { type: 'web_search_tool_result', content: [{ url: 'https://www.agrofresh.example/export', title: 'x' }] }],
  usage: { input_tokens: 10000, output_tokens: 500, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: searches } } }; } } } }) as never);

async function reply(host: string, from: string, subject: string, body: string, segment = 'fresh fruit and vegetables buyers') {
  const b = (await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, contact_email, contact_source, discovered_by, status)
    VALUES ($1,$2,$1,'AE',$3,$4,$2,'A37','replied') RETURNING id`, [host, `https://${host}`, segment, from])).rows[0].id;
  await db.query(`INSERT INTO outreach_log (buyer_prospect_id, direction, subject, status, created_by, to_email, body) VALUES ($1,'in',$2,'received','A18',$3,$4)`, [b, subject, from, body]);
}

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`INSERT INTO agent_runs (id, agent_code, trigger, status, attempt, started_at) VALUES ($1,'A18','manual','running',1,now())`, [RUN]);
  setMailTransportForTests(() => ({ sendMail: async (m: any) => { sent.push(m); return { messageId: `m${sent.length}` }; }, verify: async () => true }));
});
afterAll(async () => { setLlmClientForTests(null); await db?.end(); });

describe('buyer reply supplier search (demand first, 22 Dec)', () => {
  it('auto-replies, bounces, opt-outs, suppressed addresses and empty replies never queue a search', async () => {
    expect(replySkipReason('mailer-daemon@x.com', 'Undelivered', 'x'.repeat(50), false)).toMatch(/bounce/);
    expect(replySkipReason('a@x.com', 'Out of office', 'I am out of office until 5 Jan, back then.', false)).toBe('auto-reply');
    expect(replySkipReason('a@x.com', 'Re: offer', 'Please unsubscribe us from your list, thanks.', false)).toBe('opt-out');
    expect(replySkipReason('a@x.com', 'Re: offer', 'Not interested at this time, thank you.', false)).toBe('opt-out');
    expect(replySkipReason('a@x.com', 'Re: offer', 'We need 20 tonnes of fresh okra every month.', true)).toBe('address suppressed');
    expect(replySkipReason('a@x.com', 'Re: offer', 'ok', false)).toBe('no message text');
    expect(replySkipReason('a@x.com', 'Re: offer', 'We need 20 tonnes of fresh okra every month, delivered to Dubai.', false)).toBeNull();
  });

  it('a buyer naming a product gets suppliers (sites seen in the search only) and one owner email; others are skipped without AI', async () => {
    await reply('freshmart.example', 'buying@freshmart.example', 'Re: your offer', 'Hello, we import fresh okra and green chilli, about 20 tonnes a month to Dubai. Can you quote?\n\nOn Mon, BuySense wrote:\n> old');
    await reply('away.example', 'info@away.example', 'Automatic reply: your offer', 'I am out of office until January.');
    await reply('stop.example', 'info@stop.example', 'Re: your offer', 'Please remove us from your mailing list.');
    const q = await queueReplySearches(ctx());
    expect(q).toEqual({ queued: 1, skipped: 2 });
    expect((await llmSpentToday(db)).reserve).toBeCloseTo(0.45);
    llm('{"product":"fresh okra and green chilli","items":[{"name":"AgroFresh Exports","url":"https://agrofresh.example","country":"IN","kind":"manufacturer","email":"export@agrofresh.example","emailPage":"https://agrofresh.example/contact","what":"Fresh vegetable exporter"},{"name":"Invented Co","url":"https://invented.example","country":"IN","kind":"wholesaler","what":"not in results"}]}');
    const r = await runReplySearches(ctx());
    expect(r).toEqual({ searched: 1, noProduct: 0, failed: 0 });
    expect(calls).toBe(1);
    const row = (await db.query(`SELECT status, product, suppliers FROM reply_supplier_searches WHERE status='searched'`)).rows[0];
    expect(row.product).toBe('fresh okra and green chilli');
    expect(row.suppliers.map((s: any) => s.name)).toEqual(['AgroFresh Exports']);
    expect((await db.query(`SELECT discovered_by, contact_email, categories FROM partner_prospects WHERE host='agrofresh.example'`)).rows[0]).toMatchObject({ discovered_by: 'A18-reply', contact_email: 'export@agrofresh.example', categories: ['fresh okra and green chilli'] });
    expect((await db.query(`SELECT 1 FROM partner_prospects WHERE host='invented.example'`)).rowCount).toBe(0);
    const mail = sent.filter((m) => /Suppliers for freshmart/.test(m.subject));
    expect(mail).toHaveLength(1);
    expect(mail[0].to).toBe('owner@example.test');
    expect(sent.some((m) => /freshmart\.example/.test(String(m.to)))).toBe(false); // nothing goes to the buyer
    expect((await llmSpentToday(db)).reserve).toBe(0);
    expect(await respondingSectors(db, TRADE_SECTORS)).toEqual(['fresh fruit and vegetables']);
  });

  it('a reply with no product makes no search; at most 10 a day', async () => {
    await reply('vague.example', 'info@vague.example', 'Re: your offer', 'Sounds interesting, please send more details about your company.');
    await queueReplySearches(ctx());
    llm('{"product":null,"items":[]}', 0);
    expect(await runReplySearches(ctx())).toEqual({ searched: 0, noProduct: 1, failed: 0 });
    for (let k = 0; k < 8; k++) await reply(`more${k}.example`, `info@more${k}.example`, 'Re: offer', `We buy 5 tonnes of red onion number ${k} each month.`);
    await queueReplySearches(ctx());
    const before = calls;
    llm('{"product":"red onion","items":[]}');
    for (let k = 0; k < 6; k++) await runReplySearches(ctx());
    expect(calls - before).toBe(8); // 2 done earlier today + 8 = the daily limit of 10
    expect(Number((await db.query(`SELECT count(*) n FROM reply_supplier_searches WHERE status='pending'`)).rows[0].n)).toBe(0);
  });

  it('routine AI calls stop before the reserve kept for waiting buyers; buyer searches may use it; the cap is never exceeded', async () => {
    await db.query(`UPDATE budgets SET amount = 1.00 WHERE key='ai_daily_usd'`);
    await db.query(`INSERT INTO budgets (key, amount, currency_code) SELECT 'ai_daily_usd', 1.00, 'USD' WHERE NOT EXISTS (SELECT 1 FROM budgets WHERE key='ai_daily_usd')`);
    await db.query(`DELETE FROM agent_costs`);
    await db.query(`INSERT INTO agent_costs (agent_code, provider, model, input_tokens, output_tokens, cost_usd) VALUES ('A37','anthropic','claude-opus-5-5',0,0,0.50)`); // 22 Dec hard stop: a call needs room for its worst case
    await db.query(`UPDATE reply_supplier_searches SET searched_at = now() - interval '2 days' WHERE status <> 'pending'`); // a new day for the limit
    await reply('late.example', 'buying@late.example', 'Re: offer', 'We need 2 containers of basmati rice for Riyadh.');
    await queueReplySearches(ctx());
    expect((await llmSpentToday(db)).reserve).toBeCloseTo(0.45);
    llm('{"product":"basmati rice","items":[]}');
    await expect(llmComplete(db, env, 'A37', { system: 's', prompt: 'p' })).rejects.toBeInstanceOf(LlmBudgetError);
    expect((await runReplySearches(ctx())).searched).toBe(1);
    await db.query(`INSERT INTO agent_costs (agent_code, provider, model, input_tokens, output_tokens, cost_usd) VALUES ('A37','anthropic','claude-opus-5-5',0,0,0.50)`);
    await expect(llmComplete(db, env, 'A18', { system: 's', prompt: 'p', priority: true })).rejects.toBeInstanceOf(LlmBudgetError);
  });

  it('hard stop (owner 22 Dec: USD 2 a day): a call that could go over the cap never starts, even when the budget row is higher', async () => {
    const { worstCaseCostUsd, hardCap } = await import('@gacp/db');
    await db.query(`UPDATE budgets SET amount = 50 WHERE key='ai_daily_usd'`);
    await db.query(`DELETE FROM agent_costs`);
    expect((await llmSpentToday(db)).cap).toBe(2);
    expect(hardCap({ AI_HARD_CAP_USD: '5' })).toBe(2); // the environment can only lower it
    const req = { system: 's', prompt: 'p', maxTokens: 6000, webSearch: { maxUses: 3 } };
    const worst = worstCaseCostUsd(env, req);
    await db.query(`INSERT INTO agent_costs (agent_code, provider, model, cost_usd) VALUES ('A37','anthropic','claude-opus-5-5',$1)`, [2 - worst + 0.01]);
    await expect(llmComplete(db, env, 'A63', req)).rejects.toBeInstanceOf(LlmBudgetError);
    await expect(llmComplete(db, env, 'A18', { ...req, priority: true })).rejects.toBeInstanceOf(LlmBudgetError);
    // A call that fits reserves its worst case, then records only its real cost.
    await db.query(`DELETE FROM agent_costs`);
    llm('{"items":[]}');
    await llmComplete(db, env, 'A63', req);
    const rows = (await db.query(`SELECT model, cost_usd::float c FROM agent_costs`)).rows;
    expect(rows).toHaveLength(1); expect(rows[0].model).not.toBe('reserved'); expect(rows[0].c).toBeLessThan(worst);
    await db.query(`UPDATE budgets SET amount = 1.75 WHERE key='ai_daily_usd'`);
  });
});
