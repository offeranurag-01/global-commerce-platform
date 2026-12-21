/** A63 Growth Research with a stubbed Anthropic client: sourced findings only, hand-off to A37/A62, ROI and spend cut. Requires TEST_DATABASE_URL. */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import pg from 'pg';
import { migrate, seed, setLlmClientForTests } from '@gacp/db';
import { processJob } from '../src/orchestrator.js';
import { demandTopics } from '../src/handlers/demand-topics.js';
import { researchTopicFor, researchRoi } from '../src/handlers/growth-research.js';

const DB = process.env.TEST_DATABASE_URL!;
const env = { DATABASE_URL: DB, LLM_API_KEY: 'sk-test', LLM_PROVIDER: 'anthropic', DEFAULT_MARKET: 'US' };
let db: pg.Pool; const requests: any[] = []; let reply: any; let creativeReply: any;
const run = (code: string) => processJob(db, env, { id: `gr-${Math.random()}`, data: { agentCode: code, trigger: 'manual' }, attemptsMade: 0, opts: { attempts: 1 } } as never) as Promise<any>;
const msg = (text: string, urls: string[]) => ({ model: 'claude-opus-5-5', stop_reason: 'end_turn',
  content: [{ type: 'text', text }, { type: 'web_search_tool_result', content: urls.map((url) => ({ type: 'web_search_result', url, title: url })) }],
  usage: { input_tokens: 20000, output_tokens: 2000, cache_creation_input_tokens: 0, cache_read_input_tokens: 0, server_tool_use: { web_search_requests: 3, web_fetch_requests: 0 } } });

beforeAll(async () => {
  db = new pg.Pool({ connectionString: DB });
  await db.query('DROP SCHEMA public CASCADE; CREATE SCHEMA public;');
  await migrate(db); await seed(db);
  await db.query(`UPDATE budgets SET amount=10 WHERE key='ai_daily_usd'`);
  setLlmClientForTests(() => ({ beta: { messages: { create: async (r: any) => { requests.push(r); return r.tools ? reply : creativeReply; } } } }) as never);
});
afterAll(async () => { setLlmClientForTests(null); await db?.end(); });

describe('A63 Growth Research', () => {
  it('rotates topics through social, demand, tactics and every trade sector', () => {
    expect(researchTopicFor(0).key).toBe('social');
    expect(researchTopicFor(4).ask).toMatch(/Exclude paid ads/);
    expect(researchTopicFor(7).key).toMatch(/^sector: /);
    expect(researchTopicFor(15).key).not.toBe(researchTopicFor(7).key);
  });

  it('researches the web once a week, studies our data and thinks of new ideas daily, and sends one digest a day', async () => {
    const def = (await db.query(`SELECT daily_cost_limit_usd::float l, uses_llm, schedule FROM agent_definitions WHERE code='A63'`)).rows[0];
    expect(def).toEqual({ l: 1.5, uses_llm: true, schedule: '50 1 * * *' });
    await db.query(`INSERT INTO search_history (query, results) VALUES ('pallet racks', 0), ('pallet racks', 0)`);
    reply = msg(JSON.stringify({ findings: [
      { kind: 'channel', title: 'Free sourcing board', action: 'Post our RFQ page in the board.', forAgent: 'owner', division: 'rfq', cost: 'free', url: 'https://www.board.example/post' },
      { kind: 'tactic', title: 'Invented', action: 'Made up.', forAgent: 'A30', division: 'all', cost: 'free', url: 'https://not-searched.example' },
    ], demandKeywords: [{ keyword: 'Solar Water Pumps', url: 'https://trends.example/solar' }, { keyword: 'made up thing', url: 'https://nowhere.example' }] }),
      ['https://board.example/', 'https://trends.example/solar']);
    creativeReply = { ...msg(JSON.stringify({ ideas: [{ idea: 'Offer a free same-day quote check for pallet racks.', why: 'pallet racks searched twice with no results', how: 'A37 emails warehouses', firstResult: '3 RFQs', cost: 'free' }] }), []), content: [{ type: 'text', text: JSON.stringify({ ideas: [{ idea: 'Offer a free same-day quote check for pallet racks.', why: 'pallet racks searched twice with no results', how: 'A37 emails warehouses', firstResult: '3 RFQs', cost: 'free' }] }) }] };
    const r = await run('A63');
    expect(r.web).toHaveLength(4);
    expect(r.web[0]).toMatchObject({ topic: 'social', findings: 1, demandKeywords: 1, dropped: 1 });
    expect(r.creative).toMatchObject({ ideas: 1 });
    const web = requests.filter((x) => x.tools); const creative = requests.filter((x) => !x.tools);
    expect(web).toHaveLength(4); expect(creative).toHaveLength(1);
    expect(web[0].system).toMatch(/expects results many times that cost/);
    expect(web[0].tools[0]).toMatchObject({ type: 'web_search_20260318', max_uses: 5 });
    expect(creative[0].system).toMatch(/think beyond them/);
    expect(creative[0].messages[0].content).toContain('pallet racks');
    const rec = (await db.query(`SELECT value FROM system_settings WHERE key='growth_research'`)).rows[0].value;
    expect(rec.findings[0]).toMatchObject({ title: 'Free sourcing board' });
    expect(rec.ideas[0].idea).toMatch(/pallet racks/);
    expect(rec.demandKeywords.map((k: any) => k.keyword)).toEqual(['solar water pumps']);
    expect(await demandTopics(db)).toContain('solar water pumps');
    const oa = (await db.query(`SELECT title, reason FROM owner_actions WHERE created_by='A63'`)).rows;
    expect(oa).toHaveLength(1);
    expect(oa[0].reason).toContain('IDEA: Offer a free same-day quote check');
    expect(oa[0].reason).toContain('Free sourcing board'); expect(oa[0].reason).not.toContain('Invented');
    // Same day again: no web research (weekly), no new ideas (daily), no second digest.
    const n = requests.length;
    const r2 = await run('A63');
    expect(r2.web).toEqual([]); expect(r2.creative).toMatchObject({ skipped: 'already done today' }); expect(r2.digest).toBe(false);
    expect(requests.length).toBe(n);
  });

  it('counts results that came from its keywords', async () => {
    await db.query(`INSERT INTO buyer_prospects (name, website, host, country_code, segment, discovered_by, status) VALUES ('Pump Co','https://pump.example','pump.example','US','solar water pumps','A37','replied')`);
    const roi = await researchRoi(db, ['solar water pumps'], new Date(Date.now() - 86400_000).toISOString());
    expect(roi).toMatchObject({ prospects: 1, contacted: 1, replies: 1, signups: 0 });
    expect(roi.spendUsd).toBeGreaterThan(0);
  });

  it('stops AI at its own limit but keeps running', async () => {
    await db.query(`UPDATE agent_definitions SET daily_cost_limit_usd=0.01, persistent_state = persistent_state - 'ideasDay' WHERE code='A63'`);
    const n = requests.length;
    const r = await run('A63');
    expect(r.creative.skipped).toMatch(/no AI budget/);
    expect(requests.length).toBe(n);
  });

  it('halves its AI limit after 7 days of spend with no results, never pauses itself', async () => {
    await db.query(`DELETE FROM buyer_prospects`);
    await db.query(`UPDATE agent_definitions SET daily_cost_limit_usd=2, persistent_state = persistent_state || jsonb_build_object('roiWindowStart', (now() - interval '8 days')::text) WHERE code='A63'`);
    await db.query(`UPDATE agent_costs SET incurred_at = now() - interval '2 days' WHERE agent_code='A63'`);
    const r = await run('A63');
    expect(r.spendCut).toEqual({ from: 2, to: 1 });
    expect((await db.query(`SELECT daily_cost_limit_usd::float l, paused FROM agent_definitions WHERE code='A63'`)).rows[0]).toMatchObject({ l: 1 });
    const oa = (await db.query(`SELECT title FROM owner_actions WHERE created_by='A63' AND title LIKE '%no replies%'`)).rows;
    expect(oa).toHaveLength(1);
  });
});
