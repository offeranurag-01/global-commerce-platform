/**
 * Business metrics computed ONLY from recorded data (S21 real-time metrics,
 * S23 finance, S33 daily report). Pending commissions are never counted as
 * revenue; affiliate GMV is never revenue. Synthetic rows are always excluded.
 * Values are per currency because no conversion is implied unless rates exist.
 */
import type pg from 'pg';

type Q = pg.Pool | pg.PoolClient;
const n = (v: unknown) => (v == null ? 0 : Number(v));

async function byCurrency(db: Q, sql: string, params: unknown[]): Promise<Record<string, number>> {
  const r = await db.query(sql, params);
  return Object.fromEntries(r.rows.map((x) => [x.currency, n(x.amount)]));
}

export interface Period { from: Date; to: Date }

export async function financeSummary(db: Q, p: Period) {
  const args = [p.from, p.to];
  const commissions = async (status: string) =>
    byCurrency(db, `SELECT currency_code currency, sum(amount) amount FROM commissions WHERE status=$3 AND status_changed_at >= $1 AND status_changed_at < $2 GROUP BY 1`, [...args, status]);
  const directRevenue = await byCurrency(db,
    `SELECT o.currency_code currency, sum(oi.unit_price*oi.quantity) amount FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN offers f ON f.id=oi.offer_id
      WHERE o.paid_at >= $1 AND o.paid_at < $2 AND NOT o.is_synthetic AND f.model IN ('dropship','print_on_demand') GROUP BY 1`, args);
  const digitalRevenue = await byCurrency(db,
    `SELECT o.currency_code currency, sum(oi.unit_price*oi.quantity) amount FROM orders o JOIN order_items oi ON oi.order_id=o.id JOIN offers f ON f.id=oi.offer_id
      WHERE o.paid_at >= $1 AND o.paid_at < $2 AND NOT o.is_synthetic AND f.model = 'digital' GROUP BY 1`, args);
  const refunds = await byCurrency(db, `SELECT currency_code currency, sum(amount) amount FROM refunds WHERE status='processed' AND created_at >= $1 AND created_at < $2 GROUP BY 1`, args);
  const expensesRows = await db.query(
    `SELECT category, currency_code currency, sum(amount) amount FROM business_expenses WHERE incurred_on >= $1::date AND incurred_on < $2::date AND NOT is_synthetic GROUP BY 1,2`, args);
  const expenses: Record<string, Record<string, number>> = {};
  for (const r of expensesRows.rows) (expenses[r.category] ??= {})[r.currency] = n(r.amount);
  const totalExpenses: Record<string, number> = {};
  for (const cat of Object.values(expenses)) for (const [c, v] of Object.entries(cat)) totalExpenses[c] = (totalExpenses[c] ?? 0) + v;
  const aiCostUsd = n((await db.query(`SELECT sum(cost_usd) s FROM agent_costs WHERE incurred_at >= $1 AND incurred_at < $2`, args)).rows[0].s);
  const received = await byCurrency(db, `SELECT currency_code currency, sum(amount) amount FROM payouts_received WHERE verified AND received_at >= $1::date AND received_at < $2::date GROUP BY 1`, args);

  const approved = await commissions('approved');
  // Operating profit uses only recognised income: approved commissions + paid direct/digital sales − refunds − expenses.
  const currencies = new Set([...Object.keys(approved), ...Object.keys(directRevenue), ...Object.keys(digitalRevenue), ...Object.keys(refunds), ...Object.keys(totalExpenses)]);
  const operatingProfit: Record<string, number> = {};
  for (const c of currencies)
    operatingProfit[c] = (approved[c] ?? 0) + (directRevenue[c] ?? 0) + (digitalRevenue[c] ?? 0) - (refunds[c] ?? 0) - (totalExpenses[c] ?? 0);

  return {
    commissionsPending: await commissions('pending'),
    commissionsApproved: approved,
    commissionsReversed: await commissions('reversed'),
    commissionsPaid: await commissions('paid'),
    verifiedCashReceived: received,
    directRevenue, digitalRevenue, refunds, expenses, totalExpenses, aiCostUsd, operatingProfit,
    note: 'Pending commissions are not revenue. Merchant sale values (GMV) are excluded. Amounts are grouped by currency; no conversion applied.',
  };
}

export async function catalogueCounts(db: Q) {
  const r = (await db.query(`
    SELECT
      (SELECT count(*) FROM products WHERE merged_into IS NULL AND NOT is_synthetic) unique_products,
      (SELECT count(*) FROM product_variants v JOIN products p ON p.id=v.product_id WHERE NOT p.is_synthetic) variants,
      (SELECT count(*) FROM offers WHERE NOT is_synthetic) merchant_offers,
      (SELECT count(*) FROM offers WHERE status='active' AND NOT is_synthetic) active_offers,
      (SELECT count(*) FROM products WHERE status='active' AND NOT is_synthetic) active_products,
      (SELECT count(*) FROM products WHERE status='out_of_stock' AND NOT is_synthetic) out_of_stock_products,
      (SELECT count(DISTINCT product_id) FROM offers WHERE model IN ('affiliate','software_affiliate') AND status='active' AND NOT is_synthetic) approved_affiliate_products,
      (SELECT count(DISTINCT product_id) FROM offers WHERE model IN ('dropship','digital','print_on_demand') AND status='active' AND NOT is_synthetic) direct_sale_products,
      (SELECT count(*) FROM products WHERE status IN ('research','pending') AND NOT is_synthetic) pending_products,
      (SELECT count(*) FROM products WHERE status='needs_review' AND NOT is_synthetic) needs_review_products,
      (SELECT count(*) FROM products WHERE created_at >= date_trunc('day', now()) AND NOT is_synthetic) new_products_today,
      (SELECT count(*) FROM products WHERE is_synthetic) synthetic_products_excluded
  `)).rows[0];
  return Object.fromEntries(Object.entries(r).map(([k, v]) => [k, n(v)]));
}

export async function trafficSummary(db: Q, p: Period) {
  const r = (await db.query(`
    SELECT count(DISTINCT session_id) FILTER (WHERE event='page_view') visitors,
           count(DISTINCT session_id) FILTER (WHERE event='page_view' AND medium='organic') organic,
           count(DISTINCT session_id) FILTER (WHERE event='page_view' AND medium='social') social,
           count(DISTINCT session_id) FILTER (WHERE event='page_view' AND (props->>'returning')::boolean) returning_visitors
      FROM analytics_events WHERE occurred_at >= $1 AND occurred_at < $2`, [p.from, p.to])).rows[0];
  // Shopper clicks only: no bots or link checkers, not our own admin sessions, and from a BuySense page (a click on our
  // site always sends its page as referrer; a bare hit on /go/ with no referrer is a crawler or a copied link).
  const cq = (await db.query(`SELECT count(*) FILTER (WHERE NOT is_bot AND NOT internal AND referrer IS NOT NULL) shopper, count(*) total
      FROM affiliate_clicks WHERE clicked_at >= $1 AND clicked_at < $2`, [p.from, p.to])).rows[0];
  const clicks = n(cq.shopper);
  const conversions = n((await db.query(`SELECT count(*) c FROM commissions WHERE event_at >= $1 AND event_at < $2 AND status <> 'reversed'`, [p.from, p.to])).rows[0].c);
  const sources = (await db.query(`SELECT coalesce(source,'direct') source, count(DISTINCT session_id) visitors FROM analytics_events WHERE event='page_view' AND occurred_at >= $1 AND occurred_at < $2 GROUP BY 1 ORDER BY 2 DESC LIMIT 5`, [p.from, p.to])).rows;
  const visitors = n(r.visitors);
  // Cookie-free server counts (every browser page request, bots excluded). A visit = a page view arriving from outside the site.
  const pv = (await db.query(`SELECT coalesce(sum(views),0) views, coalesce(sum(views) FILTER (WHERE source <> 'internal'),0) visits
      FROM page_views_daily WHERE day >= $1::date AND day <= $2::date`, [p.from, p.to])).rows[0];
  const pvSources = (await db.query(`SELECT source, sum(views)::int visits FROM page_views_daily WHERE day >= $1::date AND day <= $2::date AND source <> 'internal'
      GROUP BY 1 ORDER BY 2 DESC LIMIT 6`, [p.from, p.to])).rows;
  return {
    pageViews: n(pv.views), visits: n(pv.visits), visitSources: pvSources.map((s) => ({ source: s.source, visits: n(s.visits) })),
    visitors, organic: n(r.organic), social: n(r.social), returning: n(r.returning_visitors),
    affiliateClicks: clicks, affiliateClicksAll: n(cq.total), affiliateConversions: conversions,
    affiliateConversionRate: clicks ? conversions / clicks : null,
    bestSources: sources.map((s) => ({ source: s.source, visitors: n(s.visitors) })),
  };
}

export async function agentSummary(db: Q, p: Period) {
  const states = (await db.query(`SELECT state, count(*) c FROM agent_definitions GROUP BY 1`)).rows;
  const runs = (await db.query(`SELECT status, count(*) c FROM agent_runs WHERE started_at >= $1 AND started_at < $2 GROUP BY 1`, [p.from, p.to])).rows;
  const byState: Record<string, number> = Object.fromEntries(states.map((s) => [s.state, n(s.c)]));
  const byRun: Record<string, number> = Object.fromEntries(runs.map((s) => [s.status, n(s.c)]));
  const done = (byRun.succeeded ?? 0) + (byRun.failed ?? 0);
  return {
    totalAgents: Object.values(byState).reduce((a: number, b) => a + Number(b), 0),
    byState, runs: byRun,
    automationSuccessRate: done ? (byRun.succeeded ?? 0) / done : null,
    aiCostUsd: n((await db.query(`SELECT sum(cost_usd) s FROM agent_costs WHERE incurred_at >= $1 AND incurred_at < $2`, [p.from, p.to])).rows[0].s),
  };
}

export async function ownerActionSummary(db: Q) {
  const r = await db.query(`SELECT id, kind, title, urgency, service, recommended_response, created_at FROM owner_actions WHERE status IN ('open','in_progress') ORDER BY CASE urgency WHEN 'critical' THEN 0 WHEN 'urgent' THEN 1 ELSE 2 END, created_at`);
  return { outstanding: r.rowCount ?? 0, items: r.rows };
}
