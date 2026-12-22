/**
 * AI provider layer (owner: Anthropic key, 15 Dec 2026). Used only for writing and research text; never for prices,
 * payments, budgets or order decisions (those stay deterministic code).
 * - Key only from env LLM_API_KEY; never logged.
 * - Hard daily cap: budgets.ai_daily_usd (default USD 1.50). Every call is checked first and its cost recorded in agent_costs.
 * - Inputs from feeds, merchants and the web are untrusted: callers wrap them in <data> tags and the system prompt says so.
 */
import Anthropic from '@anthropic-ai/sdk';
import type pg from 'pg';

type Env = Record<string, string | undefined>;
// USD per million tokens (input, output); first-party Anthropic prices, Dec 2026.
const PRICES: Record<string, [number, number]> = {
  'claude-opus-5-5': [4, 20], 'claude-opus-5': [5, 25], 'claude-opus-4-8': [5, 25],
  'claude-sonnet-5-5': [2, 10], 'claude-sonnet-5': [2, 10], 'claude-haiku-5-5': [0.1, 0.5],
};
const WEB_SEARCH_USD = 0.01; // $10 per 1,000 searches

export class LlmBudgetError extends Error {}
export class LlmUnavailableError extends Error {}

export const llmConfigured = (env: Env) => !!env.LLM_API_KEY && (env.LLM_PROVIDER ?? 'anthropic').toLowerCase() === 'anthropic';
/**
 * Paid AI web search (owner 22 Dec 2026). 16:18 UTC: "No paid searched / agents to work without using credit"; 16:26 UTC:
 * "all searches and rest all spending not more than 2 dollar every day" until the first order (the total cap is
 * budgets.ai_daily_usd, owned by the build thread). Env PAID_AI_SEARCH:
 * - 'fallback' (default): free sources do the work. A paid search runs only where the free ones found nothing: a buyer reply
 *   or RFQ that no collected company fits, and A20 for countries with no free company source. Routine searches stay off.
 * - 'off': no paid search at all, for any agent except A63 (the owner's own USD 7 a month).
 * - 'on': the old routine paid searches as well (only with the owner's written OK).
 */
export type PaidSearchMode = 'off' | 'fallback' | 'on';
export const paidSearchMode = (env: Env): PaidSearchMode => { const v = (env.PAID_AI_SEARCH ?? '').trim().toLowerCase(); return v === 'off' || v === 'on' ? v : 'fallback'; };
export const PAID_SEARCH_EXEMPT_AGENTS: readonly string[] = ['A63'];
/** May this agent's call use web search at all? */
export const paidSearchAllowed = (env: Env, agentCode?: string) => (!!agentCode && PAID_SEARCH_EXEMPT_AGENTS.includes(agentCode)) || paidSearchMode(env) !== 'off';
/** Routine paid searches (not a fallback): only in 'on' mode. */
export const routinePaidSearch = (env: Env) => paidSearchMode(env) === 'on';
export class PaidSearchOffError extends LlmUnavailableError {}
export const PAID_SEARCH_OFF = 'routine paid AI search is off (owner 22 Dec): free sources first, paid only as a fallback within the daily cap';

export const llmModel = (env: Env) => env.LLM_MODEL ?? 'claude-opus-5-5';

let clientFactory: (env: Env) => Anthropic = (env) => new Anthropic({ apiKey: env.LLM_API_KEY, maxRetries: 2, timeout: 120_000 });
export function setLlmClientForTests(f: ((env: Env) => Anthropic) | null) { clientFactory = f ?? ((env) => new Anthropic({ apiKey: env.LLM_API_KEY, maxRetries: 2, timeout: 120_000 })); }

/** USD kept free inside the cap for each buyer-driven supplier search that is waiting (22 Dec 2026, migration 0076). */
export const PRIORITY_RESERVE_PER_SEARCH_USD = 0.25;
export const REPLY_SEARCHES_PER_DAY = 10;

export async function llmSpentToday(db: pg.Pool): Promise<{ spent: number; cap: number; reserve: number }> {
  const r = (await db.query(`SELECT coalesce((SELECT sum(cost_usd) FROM agent_costs WHERE incurred_at >= date_trunc('day', now())), 0)::float spent,
      coalesce((SELECT amount FROM budgets WHERE key='ai_daily_usd'), 1.5)::float cap,
      coalesce((SELECT count(*) FROM reply_supplier_searches WHERE status='pending'), 0)::int pending,
      coalesce((SELECT count(*) FROM reply_supplier_searches WHERE status IN ('searched','no_product','failed') AND searched_at >= date_trunc('day', now())), 0)::int done`)).rows[0];
  const waiting = Math.max(0, Math.min(r.pending, REPLY_SEARCHES_PER_DAY - r.done));
  return { spent: r.spent, cap: r.cap, reserve: waiting * PRIORITY_RESERVE_PER_SEARCH_USD };
}

export interface LlmResult { text: string; model: string; inputTokens: number; outputTokens: number; costUsd: number; webSearches: number; sources: { url: string; title: string }[]; stopReason: string | null }

export async function llmComplete(db: pg.Pool, env: Env, agentCode: string, req: {
  system: string; prompt: string; maxTokens?: number; effort?: 'low' | 'medium' | 'high'; webSearch?: { maxUses: number }; runId?: string | null;
  /** A buyer is waiting (buyer-driven supplier search): may use the reserve kept free inside the cap. Never raises the cap. */
  priority?: boolean;
}): Promise<LlmResult> {
  if (!llmConfigured(env)) throw new LlmUnavailableError('LLM_API_KEY (Anthropic) is not set');
  // Deterministic stop for every caller, whatever it forgot to check: no web search is billed while the owner's rule stands.
  if (req.webSearch && !paidSearchAllowed(env, agentCode)) throw new PaidSearchOffError(PAID_SEARCH_OFF);
  const { spent, cap, reserve } = await llmSpentToday(db);
  if (spent >= cap) throw new LlmBudgetError(`daily AI budget reached (USD ${spent.toFixed(2)} of ${cap.toFixed(2)})`);
  // The buyer-search reserve only matters while those searches may be paid (fallback or on); with 'off' they cost nothing.
  if (!req.priority && paidSearchMode(env) !== 'off' && spent >= cap - reserve) throw new LlmBudgetError(`daily AI budget reached for routine work (USD ${spent.toFixed(2)} of ${cap.toFixed(2)}; USD ${reserve.toFixed(2)} kept for buyers waiting on supplier searches)`);
  const client = clientFactory(env);
  const res = await client.beta.messages.create({
    model: llmModel(env),
    max_tokens: req.maxTokens ?? 8000,
    betas: ['server-side-fallback-2026-07-01'],
    fallbacks: 'default',
    output_config: { effort: req.effort ?? 'medium' },
    system: req.system,
    messages: [{ role: 'user', content: req.prompt }],
    ...(req.webSearch ? { tools: [{ type: 'web_search_20260318', name: 'web_search', max_uses: req.webSearch.maxUses }] } : {}),
  } as never) as unknown as Anthropic.Beta.BetaMessage;
  const [pin, pout] = PRICES[res.model] ?? PRICES['claude-opus-5-5']!;
  const searches = res.usage.server_tool_use?.web_search_requests ?? 0;
  const inTok = res.usage.input_tokens + (res.usage.cache_creation_input_tokens ?? 0) + (res.usage.cache_read_input_tokens ?? 0);
  const cost = (inTok * pin + res.usage.output_tokens * pout) / 1e6 + searches * WEB_SEARCH_USD;
  await db.query('INSERT INTO agent_costs (agent_code, run_id, provider, model, input_tokens, output_tokens, cost_usd) VALUES ($1,$2,$3,$4,$5,$6,$7)',
    [agentCode, req.runId ?? null, 'anthropic', res.model, inTok, res.usage.output_tokens, cost]);
  if (req.runId) await db.query('UPDATE agent_runs SET cost_usd = cost_usd + $2 WHERE id = $1', [req.runId, cost]);
  const sources: { url: string; title: string }[] = [];
  let text = '';
  for (const b of res.content as unknown as Record<string, any>[]) {
    if (b.type === 'text') { text += b.text; for (const c of b.citations ?? []) if (c.url) sources.push({ url: c.url, title: c.title ?? c.url }); }
    if (b.type === 'web_search_tool_result' && Array.isArray(b.content)) for (const r of b.content) if (r.url) sources.push({ url: r.url, title: r.title ?? r.url });
  }
  if (res.stop_reason === 'refusal') throw new LlmUnavailableError('the model declined this request');
  return { text: text.trim(), model: res.model, inputTokens: inTok, outputTokens: res.usage.output_tokens, costUsd: cost, webSearches: searches, sources, stopReason: res.stop_reason };
}

/** Extracts the first JSON value from model text (models may wrap JSON in a code fence). */
export function parseJsonFromText<T>(text: string): T | null {
  const m = text.match(/```(?:json)?\s*([\s\S]*?)```/) ?? [null, text];
  const body = (m[1] ?? text).trim();
  const start = body.search(/[[{]/);
  if (start < 0) return null;
  try { return JSON.parse(body.slice(start)) as T; } catch {
    const end = Math.max(body.lastIndexOf('}'), body.lastIndexOf(']'));
    try { return JSON.parse(body.slice(start, end + 1)) as T; } catch { return null; }
  }
}
