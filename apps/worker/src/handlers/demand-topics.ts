/**
 * Open-ended demand (owner 21 Dec 2026: "don't stop on any fixed products and services ... agents should explore any services
 * and search buyers and suppliers for that"). Topics come from what people really asked for, not a fixed category list:
 * site searches that found little or nothing, RFQs and "find it for me" requests (last 30 days), and product gaps that A62
 * could not find at CJ (status 'not_found': services and B2B items CJ doesn't carry; asked for by the build thread 21 Dec).
 * When there is no fresh demand, discovery explores on its own (any product or service businesses are buying now).
 */
import type { AgentContext } from '../context.js';
import { researchDemandKeywords } from './growth-research.js';

const clean = (t: unknown) => String(t ?? '').replace(/[\r\n\t]+/g, ' ').replace(/[^\p{L}\p{N} &,./+()'-]/gu, '').replace(/\s+/g, ' ').trim().slice(0, 80);

/** Real demand topics, most asked first (deduplicated, case-insensitive). */
export async function demandTopics(db: AgentContext['db'], limit = 12): Promise<string[]> {
  const rows = (await db.query(`
    SELECT topic, sum(w)::float score FROM (
      SELECT lower(trim(query)) topic, 1 w FROM search_history WHERE searched_at >= now() - interval '30 days' AND coalesce(results, 0) <= 2 AND length(trim(query)) BETWEEN 3 AND 80
      UNION ALL SELECT lower(trim(left(request_text, 80))), 5 FROM shopping_requests WHERE created_at >= now() - interval '30 days'
      UNION ALL SELECT lower(trim(keyword)), 3 + searches + 5 * requests FROM product_gaps WHERE status = 'not_found'
      -- 24 Dec (agents as one team): a buyer's reply that the AI read as naming a product counts like a request.
      UNION ALL SELECT lower(trim(left(product, 80))), 5 FROM reply_supplier_searches WHERE status = 'searched' AND cost_usd > 0 AND product IS NOT NULL AND searched_at >= now() - interval '30 days'
    ) d GROUP BY topic ORDER BY score DESC, topic LIMIT $1`, [limit * 2])).rows;
  const out: string[] = []; const seen = new Set<string>();
  const add = (v: unknown) => { const t = clean(v); if (t.length >= 3 && !seen.has(t.toLowerCase())) { seen.add(t.toLowerCase()); out.push(t); } };
  for (const r of rows) add(r.topic);
  // 24 Dec (owner: agents work as one team): the market list the owner and the coordinator set in Admin (demand_focus). It steers
  // searches only, after real asks; it is never worded to anyone as "buyers are asking" (supplier emails use openDemand()).
  for (const t of await demandFocus(db)) add(t);
  // A63 Growth Research (owner 21 Dec): what the market wants now, each backed by a source page. Real asks come first.
  for (const k of await researchDemandKeywords(db).catch(() => [] as string[])) add(k);
  return out.slice(0, limit);
}

/** Topics set in Admin → settings demand_focus (owner's and coordinator's market list), cleaned, at most 15. */
export async function demandFocus(db: AgentContext['db']): Promise<string[]> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key='demand_focus'`)).rows[0]?.value as { topics?: unknown } | undefined;
  return (Array.isArray(v?.topics) ? v!.topics : []).map(clean).filter((t) => t.length >= 3).slice(0, 15);
}

/** Marker segment: the search picks a product or service with current business demand itself. */
export const EXPLORE = 'explore: any product or service businesses are buying now';
