/**
 * Team signals (owner, 15 Dec 2026: "agents see what is working in the market daily ... pass information to each other").
 * A07 writes one shared record of what is working for US shoppers; A06, A25, A30, A39 and A61 read it.
 * Sources are real data only: clicks to shops, product page views, on-site searches, Search Console queries and
 * price drops in the partner feeds. No external "trend" claim is invented; the record lists its sources.
 */
import type pg from 'pg';
import { agentScope, SCOPE_EXCLUDED_COUNTRIES, type AgentScope } from '@gacp/core';

type MarketCtx = { db: { query: pg.Pool['query'] }; env: Record<string, string | undefined>; now: Date };
/** Today's market for A30's product posts and A25's guides: the countries with active in-stock offers, excluded countries left out, rotating by day. */
export async function marketOfTheDay(ctx: MarketCtx): Promise<string> {
  const rows = (await ctx.db.query(`SELECT country_code c FROM offers WHERE status='active' AND availability='in_stock' AND price > 0 AND country_code IS NOT NULL
      AND NOT (country_code = ANY($1::text[])) GROUP BY 1 ORDER BY 1`, [SCOPE_EXCLUDED_COUNTRIES])).rows.map((r) => String(r.c).trim().toUpperCase());
  if (!rows.length) return (ctx.env.DEFAULT_MARKET ?? 'US').toUpperCase();
  return rows[Math.floor(ctx.now.getTime() / 86400_000) % rows.length]!;
}
/** Today's market for the affiliate-network agents (A16 list, A17 auto-join): every active country of the site that takes
 * affiliate offers, excluded countries left out, one a day in turn (owner 22 Dec: never only the US). */
export async function affiliateMarketOfTheDay(ctx: MarketCtx): Promise<string> {
  if (ctx.env.DISCOVERY_MARKET) return ctx.env.DISCOVERY_MARKET.toUpperCase(); // explicit pin (tests); not set on the live site
  const rows = (await ctx.db.query(`SELECT code c FROM countries WHERE is_active AND affiliate_enabled AND NOT (code = ANY($1::text[])) ORDER BY code`,
    [SCOPE_EXCLUDED_COUNTRIES])).rows.map((r) => String(r.c).trim().toUpperCase());
  if (!rows.length) return (ctx.env.DISCOVERY_MARKET ?? 'US').toUpperCase();
  return rows[Math.floor(ctx.now.getTime() / 86400_000) % rows.length]!;
}


export interface TeamSignals {
  at: string;
  market: string;
  hotCategories: { id: string; name: string; slug: string; score: number; why: string[] }[];
  hotKeywords: { keyword: string; source: string; n: number }[];
  gaps: { keyword: string; n: number }[];
  sources: string[];
  /** The owner's monthly revenue target and pace (from A61), so every agent reading the signals sees the goal. */
  target?: { month: string; targetUsd: number; actualUsd: number; neededPerDayUsd: number; daysLeft: number } | null;
  /** Owner's target in force (23 Dec 2026): order value (GMV) in January 2027, not revenue. */
  gmvTarget?: { month: string; orderValueUsd: number; note: string } | null;
  /** Owner's long-term goal (17 Dec 2026), shared with every agent. It never changes spend caps or approval rules. */
  northStar?: { goal: string; valuationUsd: number; by: string; note: string | null } | null;
  /** Owner's standing rule (22 Dec 2026): every country except the excluded ones, every legal trade except hazardous goods. */
  scope?: AgentScope;
}

/** Signals younger than 48 hours, or an empty set. */
export async function readSignals(db: pg.Pool | pg.PoolClient): Promise<{ hotCategoryIds: string[]; signals: TeamSignals | null }> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key='team_signals' AND updated_at > now() - interval '48 hours'`)).rows[0]?.value as TeamSignals | undefined;
  return { hotCategoryIds: v?.hotCategories?.map((c) => c.id) ?? [], signals: v ?? null };
}

export async function computeSignals(db: pg.Pool | pg.PoolClient, market: string, now: Date): Promise<TeamSignals> {
  const since = new Date(now.getTime() - 7 * 86400_000).toISOString();
  // Category score: clicks to shops (x3), product page views (x1), live price drops >= 10% (x0.5), new products this week (x0.2).
  const cats = (await db.query(`
    WITH clicks AS (SELECT p.category_id id, count(*)::int n FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id JOIN products p ON p.id=o.product_id
                     WHERE k.clicked_at >= $1 AND (k.country_code=$2 OR o.country_code=$2) GROUP BY 1),
         views AS (SELECT p.category_id id, sum(v.views)::int n FROM page_views_daily v JOIN products p ON v.path = '/p/' || p.slug
                     WHERE v.day >= $1::date GROUP BY 1),
         deals AS (SELECT p.category_id id, count(DISTINCT p.id)::int n FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active' AND o.country_code=$2
                     WHERE p.status='active' AND p.deal_pct >= 10 GROUP BY 1),
         fresh AS (SELECT p.category_id id, count(DISTINCT p.id)::int n FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active' AND o.country_code=$2
                     WHERE p.status='active' AND coalesce(p.published_at, p.created_at) >= $1 GROUP BY 1)
    SELECT c.id, c.name, c.slug, coalesce(k.n,0) clicks, coalesce(v.n,0) views, coalesce(d.n,0) deals, coalesce(f.n,0) fresh,
           (3*coalesce(k.n,0) + coalesce(v.n,0) + 0.5*coalesce(d.n,0) + 0.2*coalesce(f.n,0))::float score
      FROM categories c LEFT JOIN clicks k ON k.id=c.id LEFT JOIN views v ON v.id=c.id LEFT JOIN deals d ON d.id=c.id LEFT JOIN fresh f ON f.id=c.id
     WHERE coalesce(k.n,0) + coalesce(v.n,0) + coalesce(d.n,0) + coalesce(f.n,0) > 0
     ORDER BY score DESC LIMIT 8`, [since, market])).rows;
  const hotCategories = cats.map((c) => ({ id: c.id, name: c.name, slug: c.slug, score: Math.round(c.score * 10) / 10,
    why: [c.clicks && `${c.clicks} clicks to shops`, c.views && `${c.views} product views`, c.deals && `${c.deals} price drops`, c.fresh && `${c.fresh} new products`].filter(Boolean) as string[] }));
  const searches = (await db.query(`SELECT lower(trim(query)) q, count(*)::int n FROM search_history WHERE searched_at >= $1 AND (country_code IS NULL OR country_code=$2)
      GROUP BY 1 HAVING count(*) >= 2 ORDER BY 2 DESC LIMIT 10`, [since, market])).rows;
  const gsc = (await db.query(`SELECT query q, impressions n FROM search_queries WHERE period_end >= $1::date - 7 ORDER BY impressions DESC LIMIT 10`, [now.toISOString().slice(0, 10)]).catch(() => ({ rows: [] }))).rows;
  const gaps = (await db.query(`SELECT lower(trim(query)) keyword, count(*)::int n FROM search_history WHERE searched_at >= $1 AND results = 0 GROUP BY 1 HAVING count(*) >= 2 ORDER BY 2 DESC LIMIT 10`, [since])).rows;
  const hotKeywords = [...searches.map((s) => ({ keyword: s.q, source: 'site search', n: s.n })), ...gsc.map((s) => ({ keyword: s.q, source: 'Google Search Console', n: Number(s.n) }))];
  // 24 Dec: agents saw the closed December USD 5,000 target. Only while monthly_revenue_usd is above 0; the GMV target goes as gmvTarget.
  const revOn = Number((await db.query(`SELECT value::float v FROM business_targets WHERE key='monthly_revenue_usd'`).catch(() => ({ rows: [] }))).rows[0]?.v ?? 0) > 0;
  const t = revOn ? (await db.query(`SELECT month, target::float, actual::float, detail FROM monthly_targets WHERE metric='revenue_usd' ORDER BY month DESC LIMIT 1`).catch(() => ({ rows: [] }))).rows[0] : undefined;
  const g = (await db.query(`SELECT value::float v FROM business_targets WHERE key='gmv_target_2027_01'`).catch(() => ({ rows: [] }))).rows[0];
  const gmvTarget = g && g.v > 0 ? { month: '2027-01', orderValueUsd: g.v, note: 'Order value (GMV) through BuySense from any number of orders, not our revenue; deals from the first week of January' } : null;
  const target = t ? { month: String(t.month instanceof Date ? t.month.toISOString() : t.month).slice(0, 7), targetUsd: t.target, actualUsd: t.actual,
    neededPerDayUsd: Number(t.detail?.neededPerDay ?? 0), daysLeft: Number(t.detail?.daysLeft ?? 0) } : null;
  const ns = (await db.query(`SELECT value::float v, note FROM business_targets WHERE key='north_star_valuation_usd'`).catch(() => ({ rows: [] }))).rows[0];
  const northStar = ns ? { goal: `Build BuySense into a $${(ns.v / 1e9).toFixed(0)} billion company`, valuationUsd: ns.v, by: '2027-12-31', note: ns.note ?? null } : null;
  return { at: now.toISOString(), market, target, gmvTarget, northStar, scope: agentScope(), hotCategories, hotKeywords, gaps,
    sources: ['clicks to shops', 'product page views', 'partner feed price drops', 'new feed products', 'site search', 'Search Console (when connected)'] };
}

export async function saveSignals(db: pg.Pool | pg.PoolClient, s: TeamSignals) {
  await db.query(`INSERT INTO system_settings (key, value) VALUES ('team_signals', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify(s)]);
}
