/**
 * Open-ended demand (owner 21 Dec 2026: "don't stop on any fixed products and services ... agents should explore any services
 * and search buyers and suppliers for that"). Topics come from what people really asked for, not a fixed category list:
 * site searches that found little or nothing, RFQs and "find it for me" requests (last 30 days), and product gaps that A62
 * could not find at CJ (status 'not_found': services and B2B items CJ doesn't carry; asked for by the build thread 21 Dec).
 * When there is no fresh demand, discovery explores on its own (any product or service businesses are buying now).
 */
import type { AgentContext } from '../context.js';
import { notTestRequestSql } from '@gacp/core';
import { researchDemandKeywords } from './growth-research.js';

const clean = (t: unknown) => String(t ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\p{L}\p{N} &,./+()'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);

/**
 * Real demand topics, most asked first (deduplicated, case-insensitive).
 * scope 'business' (24 Dec, coordinator after the 23 Dec report listed "wireless earbuds, soccer jersey, mug" as the demand A20 and
 * A37 search): business requests (RFQs), products named in buyers' replies, then the Admin market list. Shop site searches,
 * "find it for me" requests, CJ product gaps and A63's consumer trend keywords are shop demand and stay out of it.
 * scope 'all' (A25 buying guides, A20's shop-supplier turn): everything, as before.
 * Either way, a topic that is the name of one of our own suppliers or registered companies (e.g. a search for "matestlab") is not demand.
 */
export async function demandTopics(db: AgentContext['db'], limit = 12, scope: 'all' | 'business' = 'all'): Promise<string[]> {
  const shop = scope === 'all';
  const rows = (await db.query(`
    SELECT topic, sum(w)::float score FROM (
      SELECT lower(trim(query)) topic, 1 w FROM search_history WHERE $2 AND searched_at >= now() - interval '30 days' AND coalesce(results, 0) <= 2 AND length(trim(query)) BETWEEN 3 AND 80
      UNION ALL SELECT lower(trim(left(request_text, 80))), 5 FROM shopping_requests WHERE created_at >= now() - interval '30 days' AND ($2 OR kind = 'business')
        -- 25 Dec: our own TEST requests are never demand (an Instagram post listed "test - internal form check" as an example).
        AND ${notTestRequestSql()}
      UNION ALL SELECT lower(trim(keyword)), 3 + searches + 5 * requests FROM product_gaps WHERE $2 AND status = 'not_found'
      -- 24 Dec (agents as one team): a buyer's reply that the AI read as naming a product counts like a request.
      UNION ALL SELECT lower(trim(left(product, 80))), 5 FROM reply_supplier_searches WHERE status = 'searched' AND cost_usd > 0 AND product IS NOT NULL AND searched_at >= now() - interval '30 days'
    ) d GROUP BY topic ORDER BY score DESC, topic LIMIT $1`, [limit * 2, shop])).rows;
  const own = await ownNames(db);
  const out: string[] = []; const seen = new Set<string>();
  const add = (v: unknown) => { const t = clean(v); if (t.length >= 3 && !/^test\b/i.test(t) && !seen.has(t.toLowerCase()) && !isOwnName(t, own)) { seen.add(t.toLowerCase()); out.push(t); } };
  for (const r of rows) add(r.topic);
  // 24 Dec (owner: agents work as one team): the market list the owner and the coordinator set in Admin (demand_focus). It steers
  // searches only, after real asks; it is never worded to anyone as "buyers are asking" (supplier emails use openDemand()).
  for (const t of await demandFocus(db)) add(t);
  // A63 Growth Research (owner 21 Dec): what shoppers want now, each backed by a source page. Shop demand: never in the business list.
  if (shop) for (const k of await researchDemandKeywords(db).catch(() => [] as string[])) add(k);
  return out.slice(0, limit);
}

const squash = (t: string) => t.toLowerCase().replace(/[^\p{L}\p{N}]/gu, '');
/** Our own side: BuySense, our suppliers and registered supplier companies (e.g. Matest Labs). Names of 4+ letters, squashed. */
async function ownNames(db: AgentContext['db']): Promise<string[]> {
  const r = await db.query(`SELECT name n FROM suppliers UNION SELECT company FROM supplier_accounts`).catch(() => ({ rows: [] as { n: string }[] }));
  return [...new Set(['buysense', 'matestlab', 'matestlabs', ...r.rows.map((x) => squash(String(x.n ?? '')).replace(/(private|pvt|limited|ltd|llp|inc|llc|labs?)$/g, ''))])].filter((n) => n.length >= 4);
}
export function isOwnName(topic: string, own: string[]): boolean {
  const t = squash(topic);
  return own.some((n) => t === n || t.includes(n) || (t.length >= 6 && n.startsWith(t)));
}

/** Topics set in Admin → settings demand_focus (owner's and coordinator's market list), cleaned, at most 15. */
export async function demandFocus(db: AgentContext['db']): Promise<string[]> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key='demand_focus'`)).rows[0]?.value as { topics?: unknown } | undefined;
  return (Array.isArray(v?.topics) ? v!.topics : []).map(clean).filter((t) => t.length >= 3).slice(0, 15);
}

/** Marker segment: the search picks a product or service with current business demand itself. */
export const EXPLORE = 'explore: any product or service businesses are buying now';
