/** AI agents (A25, A20, A37, A40) with a stubbed Anthropic client. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setLlmClientForTests, llmComplete, LlmBudgetError, parseJsonFromText } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, LLM_API_KEY: 'sk-test', LLM_PROVIDER: 'anthropic', DEFAULT_MARKET: 'US', PAID_AI_SEARCH: 'on' };
let db: pg.Pool; const requests: any[] = []; let reply: any;
const run = (code: string) => processJob(db, env, { id: `ai-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const words = (n: number) => Array.from({ length: n }, (_, i) => `word${i % 50}`).join(' ');

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  setLlmClientForTests(() => ({ beta: { messages: { create: async (r: any) => { requests.push(r); return reply; } } } }) as never);
  const cat = (await db.query(`SELECT id FROM categories WHERE parent_id IS NULL ORDER BY slug LIMIT 1`)).rows[0].id;
  for (const s of ['kettle-a', 'kettle-b', 'kettle-c']) {
    const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, category_id) VALUES ($1,$1,'physical','active',$2) RETURNING id`, [s, cat])).rows[0].id;
    await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id) VALUES ($1,'affiliate','US','USD',20,'active','Shop',$2)`, [p, s]);
  }
});
afterAll(async () => { setLlmClientForTests(null); await db?.end(); });

const msg = (text: string, extra: any = {}) => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn', content: [{ type: 'text', text }, ...(extra.content ?? [])],
  usage: { input_tokens: 2000, output_tokens: 1000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: extra.searches ? { web_search_requests: extra.searches, web_fetch_requests: 0 } : null } });

describe('AI agents', () => {
  it('A25 writes a guide from catalogue facts only, strips foreign links, adds disclosure, and A26/A25 publish it', async () => {
    reply = msg(`# Choosing a kettle\n\n## What matters\n${words(420)} See [kettle-a](/p/kettle-a) and [evil](https://evil.example) and [kettle-b](/p/kettle-b).`);
    const r = await run('A25');
    expect(r).toMatchObject({ written: 1, title: 'Choosing a kettle', products: 3 });
    expect(requests[0].system).toMatch(/Never write prices/);
    expect(requests[0].messages[0].content).toContain('<product path="/p/kettle-a">');
    expect(requests[0].fallbacks).toBe('default');
    const a = (await db.query(`SELECT status, body_md FROM articles`)).rows[0];
    expect(a.status).toBe('verifying');
    expect(a.body_md).toContain('[kettle-a](/p/kettle-a)');
    expect(a.body_md).not.toContain('evil.example');
    expect(a.body_md).toMatch(/affiliate links/);
    expect((await db.query(`SELECT cost_usd::float FROM agent_costs WHERE agent_code='A25'`)).rows[0].cost_usd).toBeCloseTo((2000 * 4 + 1000 * 20) / 1e6, 6);
    await run('A26');
    expect((await db.query(`SELECT status FROM articles`)).rows[0].status).toBe('approved');
    expect((await run('A25')).published).toBe(1); // no second category: only publishes
    expect((await db.query(`SELECT status FROM articles`)).rows[0].status).toBe('published');
  });

  it('A25 does not write about a covered category again, even when the guide lost its categoryId (S16.7, 25 Dec)', async () => {
    await db.query(`UPDATE articles SET verification='{}'::jsonb`);
    const n = requests.length;
    expect((await run('A25')).written).toBe(0);
    expect(requests.length).toBe(n);
    // 31 days after publishing the category is open again, although A26's weekly recheck keeps updated_at fresh.
    await db.query(`UPDATE articles SET published_at=now() - interval '31 days', updated_at=now()`);
    reply = msg(`# Choosing a kettle again\n\n${words(420)}`);
    expect((await run('A25')).written).toBe(1);
    await db.query(`DELETE FROM articles WHERE title='Choosing a kettle again'`);
    await db.query(`UPDATE articles SET published_at=now()`);
  });

  it('A25 answers an open Search Console query first, with products that match it, and marks the query used (24 Dec)', async () => {
    const cat = (await db.query(`SELECT id FROM categories WHERE id NOT IN (SELECT category_id FROM products WHERE category_id IS NOT NULL) ORDER BY slug LIMIT 1`)).rows[0].id;
    for (const s of ['steel bottle 1', 'steel bottle 2', 'steel bottle 3', 'plastic cup 1']) {
      const p = (await db.query(`INSERT INTO products (slug, title, product_type, status, category_id) VALUES ($1,$2,'physical','active',$3) RETURNING id`, [s.replace(/ /g, '-'), s, cat])).rows[0].id;
      await db.query(`INSERT INTO offers (product_id, model, country_code, currency_code, price, status, source_merchant, source_product_id) VALUES ($1,'affiliate','US','USD',20,'active','Shop',$2)`, [p, s]);
    }
    await db.query(`INSERT INTO search_queries (query, clicks, impressions, ctr, position, period_start, period_end, opportunity, opportunity_score)
      VALUES ('best steel bottle', 0, 90, 0, 12, current_date - 28, current_date - 1, 'page_two', 18), ('unrelated thing', 0, 500, 0, 12, current_date - 28, current_date - 1, 'page_two', 99)`);
    requests.length = 0;
    reply = msg(`# Steel bottles\n\n${words(420)}`);
    const r = await run('A25');
    expect(r).toMatchObject({ written: 1, topic: 'best steel bottle', topicFrom: 'search_console' });
    expect(requests[0].messages[0].content).toContain('Readers searched for "best steel bottle"');
    expect(requests[0].messages[0].content.indexOf('steel bottle')).toBeLessThan(requests[0].messages[0].content.indexOf('plastic cup'));
    expect((await db.query(`SELECT persistent_state->'usedQueries' u FROM agent_definitions WHERE code='A25'`)).rows[0].u).toHaveProperty('best steel bottle');
  });

  it('A20 keeps only suppliers whose site appeared in the search results, saves them as prospects with evidence and tells the owner', async () => {
    reply = msg('```json\n{"items":[{"name":"RealSupplier","url":"https://www.realsupplier.com/api","kind":"wholesaler","country":"us","api":"https://realsupplier.com/docs","commission":"n/a","what":"Wholesale with API","howToJoin":"Sign up form"},{"name":"Made Up","url":"https://invented.example","what":"x","howToJoin":"z"}]}\n```',
      { searches: 3, content: [{ type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://realsupplier.com/', title: 'RealSupplier' }] }] });
    const r = await run('A20');
    expect(r).toMatchObject({ found: 1, added: 1, dropped: 1, webSearches: 3 });
    expect(requests.at(-1).tools[0]).toMatchObject({ type: 'web_search_20260318', max_uses: 5 });
    const pr = (await db.query(`SELECT kind, host, country_code, api_url, commission, status, discovered_by FROM partner_prospects`)).rows;
    expect(pr).toEqual([{ kind: 'wholesaler', host: 'realsupplier.com', country_code: 'US', api_url: 'https://realsupplier.com/docs', commission: null, status: 'prospect', discovered_by: 'A20' }]);
    const oa = (await db.query(`SELECT reason, title FROM owner_actions WHERE created_by='A20'`)).rows[0];
    expect(oa.title).toMatch(/not partners yet/);
    expect(oa.reason).toContain('RealSupplier'); expect(oa.reason).not.toContain('Made Up');
    expect((await run('A20')).added).toBe(0); // same site again: no duplicate
  });

  it('A37 finds promotion and earning ideas once a day, keeps only sourced ones, and tells the owner', async () => {
    reply = msg('{"items":[{"division":"rfq","type":"promotion","idea":"List on a free B2B sourcing board.","why":"Buyers post there.","cost":"free","url":"https://b2bboard.com/submit"},{"division":"shop","type":"earning","idea":"Invented","why":"x","cost":"free","url":"https://made-up.example"},{"division":"nope","type":"promotion","idea":"bad division","url":"https://b2bboard.com/x"}]}',
      { searches: 2, content: [{ type: 'web_search_tool_result', content: [{ type: 'web_search_result', url: 'https://www.b2bboard.com/', title: 'Board' }] }] });
    const r = await run('A37');
    expect(r.ideas).toMatchObject({ ideas: 1, dropped: 2 });
    const oa = (await db.query(`SELECT title, reason FROM owner_actions WHERE created_by='A37' AND title LIKE 'New promotion%'`)).rows;
    expect(oa).toHaveLength(1);
    expect(oa[0].reason).toContain('[RFQ · promotion] List on a free B2B sourcing board.');
    expect(oa[0].reason).not.toContain('made-up');
    const n = requests.length;
    expect((await run('A37')).ideas).toBeUndefined(); // once a day after a success
    expect(requests.length).toBe(n);
  });

  it('stops at the daily AI budget', async () => {
    await db.query(`UPDATE budgets SET amount=0.01 WHERE key='ai_daily_usd'`);
    await expect(llmComplete(db, env, 'A37', { system: 's', prompt: 'p' })).rejects.toBeInstanceOf(LlmBudgetError);
    await db.query(`UPDATE budgets SET amount=1.5 WHERE key='ai_daily_usd'`);
    expect((await run('A40'))).toMatchObject({ aiEnabled: true });
  });

  it('parses JSON wrapped in text', () => {
    expect(parseJsonFromText<{ a: number }>('Here:\n```json\n{"a":1}\n```')).toEqual({ a: 1 });
    expect(parseJsonFromText('no json')).toBeNull();
  });

  it("A20 in 'fallback' (default, owner 22 Dec: free first, USD 2 a day in all) pays only for countries with no free company source; 'off' never pays", async () => {
    const runWith = (e: Record<string, string>) => processJob(db, { ...env, ...e }, { id: `ai-${Math.random()}`, data: { agentCode: 'A20', trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
    const before = requests.length;
    await db.query(`DELETE FROM system_settings WHERE key='demand_focus'`); // the country fallback, not the demand-topic day
    await db.query(`UPDATE country_agents SET free_source = 'wikidata'`);
    expect(await runWith({ PAID_AI_SEARCH: '' })).toMatchObject({ paidSearch: 'fallback', free: { countries: expect.any(Number) } });
    expect(requests.length).toBe(before);
    await db.query(`UPDATE country_agents SET free_source = 'none' WHERE country_code IN ('TV','NR')`);
    expect(await runWith({ PAID_AI_SEARCH: 'off' })).toMatchObject({ paidSearch: 'off' });
    expect(requests.length).toBe(before);
    reply = msg('{"items":[]}', { searches: 1 });
    await runWith({ PAID_AI_SEARCH: '' });
    expect(requests.length).toBe(before + 1);
    expect(requests.at(-1).messages[0].content).toMatch(/Tuvalu/);
    expect(requests.at(-1).messages[0].content).toMatch(/Nauru/);
  });
});
