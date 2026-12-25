/**
 * A37's own share of the shared daily AI budget (21 Dec 2026, owner: "why not sending emails").
 * A37 used to be budget-paused by A57 as soon as its AI spend passed its daily limit, which also stopped the FREE parts
 * (company crawler, supplier and buyer emails) for the rest of the day: it really ran about once a day. Now A57 leaves A37
 * running and A37 checks this share before every AI call instead, so only the AI calls stop at the limit.
 */
import type { AgentContext } from '../context.js';

export const SELF_LIMITED_AGENTS = new Set(['A37', 'A63']);

/** USD A37 may spend on AI today: A37_DISCOVERY_DAILY_USD if set, else the agent's own daily limit (default 0.60). */
/** USD of A37's share kept for contract-winner lookups while winners wait (22 Dec: 0 looked up all day, the share went first to other calls). */
export const AWARD_LOOKUP_RESERVE_USD = 0.25;
/** True while contract-award winners wait for their website and email lookup. */
export async function awardsWaiting(db: AgentContext['db']): Promise<boolean> {
  return !!(await db.query(`SELECT 1 FROM contract_awards WHERE status='new' LIMIT 1`)).rowCount;
}

/** `reserveForAwards`: routine A37 AI calls (discovery, contact lookups, ideas) leave AWARD_LOOKUP_RESERVE_USD for the winner lookup. */
export async function a37AiShare(ctx: Pick<AgentContext, 'db' | 'env'>, reserveForAwards = false): Promise<{ spent: number; share: number; room: boolean }> {
  const r = (await ctx.db.query(`SELECT coalesce((SELECT sum(cost_usd) FROM agent_costs WHERE agent_code='A37' AND incurred_at >= date_trunc('day', now())), 0)::float spent,
      (SELECT daily_cost_limit_usd::float FROM agent_definitions WHERE code='A37') lim`)).rows[0] ?? {};
  const share = Number(ctx.env.A37_DISCOVERY_DAILY_USD ?? (Number(r.lim) > 0 ? r.lim : 0.6));
  const spent = Number(r.spent ?? 0);
  return { spent, share, room: spent < share - (reserveForAwards ? AWARD_LOOKUP_RESERVE_USD : 0) };
}

/** Any self-limited agent's share of today's AI budget: env override, else its own daily limit in agent_definitions, else `fallback`. */
export async function aiShare(ctx: Pick<AgentContext, 'db' | 'env'>, code: string, envKey: string, fallback: number): Promise<{ spent: number; share: number; room: boolean }> {
  const r = (await ctx.db.query(`SELECT coalesce((SELECT sum(cost_usd) FROM agent_costs WHERE agent_code=$1 AND incurred_at >= date_trunc('day', now())), 0)::float spent,
      (SELECT daily_cost_limit_usd::float FROM agent_definitions WHERE code=$1) lim`, [code])).rows[0] ?? {};
  const share = Number(ctx.env[envKey] ?? (Number(r.lim) > 0 ? r.lim : fallback));
  const spent = Number(r.spent ?? 0);
  return { spent, share, room: spent < share };
}
