import { financeSummary, catalogueCounts, trafficSummary, agentSummary, ownerActionSummary } from '@gacp/db';
import type { AgentHandler } from '../context.js';

function yesterdayIST(now: Date) {
  // IST = UTC+5:30. Report covers the previous IST calendar day.
  const istNow = new Date(now.getTime() + 330 * 60_000);
  const startIst = Date.UTC(istNow.getUTCFullYear(), istNow.getUTCMonth(), istNow.getUTCDate() - 1);
  const from = new Date(startIst - 330 * 60_000);
  return { from, to: new Date(from.getTime() + 86_400_000), label: new Date(startIst).toISOString().slice(0, 10) };
}

// ─── A03 CFO ───
export const cfo: AgentHandler = async (ctx) => {
  const monthStart = new Date(Date.UTC(ctx.now.getUTCFullYear(), ctx.now.getUTCMonth(), 1));
  const mtd = await financeSummary(ctx.db, { from: monthStart, to: ctx.now });
  await ctx.setState({ monthToDate: mtd, computedAt: ctx.now.toISOString() });
  return { monthToDate: mtd };
};

// ─── A49 Profitability ───
export const profitability: AgentHandler = async (ctx) => {
  const byProduct = await ctx.db.query(`
    SELECT p.id, p.title, o.currency_code currency,
           sum(oi.unit_price*oi.quantity) revenue, sum(coalesce(oi.unit_cost,0)*oi.quantity) cost
      FROM order_items oi JOIN orders o ON o.id=oi.order_id JOIN offers f ON f.id=oi.offer_id JOIN products p ON p.id=f.product_id
     WHERE o.paid_at > now() - interval '30 days' AND NOT o.is_synthetic
     GROUP BY 1,2,3 ORDER BY sum(oi.unit_price*oi.quantity) - sum(coalesce(oi.unit_cost,0)*oi.quantity) DESC LIMIT 20`);
  const byProgramme = await ctx.db.query(`
    SELECT ap.name, c.currency_code currency, sum(c.amount) FILTER (WHERE c.status IN ('approved','paid')) approved, sum(c.amount) FILTER (WHERE c.status='reversed') reversed
      FROM commissions c JOIN affiliate_programmes ap ON ap.id=c.programme_id WHERE c.event_at > now() - interval '30 days' GROUP BY 1,2`);
  const byCountry = await ctx.db.query(`
    SELECT o.country_code, count(*) clicks FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id WHERE k.clicked_at > now() - interval '30 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`);
  const result = { topProducts30d: byProduct.rows, programmes30d: byProgramme.rows, clicksByCountry30d: byCountry.rows };
  await ctx.setState(result);
  return result;
};

// ─── A60 Owner reporting: daily CEO report at 08:00 IST (S33) ───
export const ownerReporting: AgentHandler = async (ctx) => {
  const p = yesterdayIST(ctx.now);
  const monthStart = new Date(Date.UTC(ctx.now.getUTCFullYear(), ctx.now.getUTCMonth(), 1));
  const [fin, mtd, cat, traffic, agents, actions] = await Promise.all([
    financeSummary(ctx.db, p), financeSummary(ctx.db, { from: monthStart, to: ctx.now }), catalogueCounts(ctx.db),
    trafficSummary(ctx.db, p), agentSummary(ctx.db, p), ownerActionSummary(ctx.db),
  ]);
  const q = async (sql: string, args: unknown[] = [p.from, p.to]) => Number((await ctx.db.query(sql, args)).rows[0].n);
  const targets = Object.fromEntries((await ctx.db.query(`SELECT key, value::float v FROM business_targets`)).rows.map((r) => [r.key, r.v]));
  const failedRecent = (await ctx.db.query(`SELECT agent_code, error FROM agent_runs WHERE status='failed' AND started_at >= $1 AND started_at < $2 ORDER BY started_at DESC LIMIT 10`, [p.from, p.to])).rows;
  const upcoming = (await ctx.db.query(`SELECT code, name, next_run_at FROM agent_definitions WHERE next_run_at < now() + interval '24 hours' AND state NOT IN ('paused','disabled','waiting_dependency') ORDER BY next_run_at LIMIT 20`)).rows;
  const waiting = (await ctx.db.query(`SELECT code, name, unmet_requirements FROM agent_definitions WHERE state='waiting_dependency' ORDER BY code`)).rows;

  const report = {
    reportDate: p.label, generatedAt: ctx.now.toISOString(), timezone: 'Asia/Kolkata',
    business: {
      directRevenue: fin.directRevenue, digitalRevenue: fin.digitalRevenue,
      approvedCommissions: fin.commissionsApproved, pendingCommissions: fin.commissionsPending,
      totalExpenses: fin.totalExpenses, operatingProfit: fin.operatingProfit, verifiedCashReceipts: fin.verifiedCashReceived,
      monthToDateOperatingProfit: mtd.operatingProfit,
      monthlyTargetUsd: targets.revenue_milestone_1 ?? null,
    },
    product: {
      totalActiveProducts: cat.active_products,
      newProductsDiscovered: await q(`SELECT count(*) n FROM products WHERE created_at >= $1 AND created_at < $2 AND NOT is_synthetic`),
      newProductsPublished: await q(`SELECT count(*) n FROM products WHERE published_at >= $1 AND published_at < $2 AND NOT is_synthetic`),
      productsUpdated: await q(`SELECT count(*) n FROM products WHERE updated_at >= $1 AND updated_at < $2 AND created_at < $1 AND NOT is_synthetic`),
      productsRemoved: await q(`SELECT count(*) n FROM products WHERE status IN ('removed','suspended') AND updated_at >= $1 AND updated_at < $2`),
      priceChanges: await q(`SELECT count(*) n FROM price_history WHERE observed_at >= $1 AND observed_at < $2`),
      newMerchants: await q(`SELECT count(*) n FROM merchants WHERE created_at >= $1 AND created_at < $2`),
      pendingAffiliateApplications: await q(`SELECT count(*) n FROM programme_applications WHERE status IN ('submitted','pending','awaiting_owner')`, []),
    },
    traffic: {
      ...traffic,
      earningsPerVisitor: traffic.visitors ? Object.fromEntries(Object.entries(fin.commissionsApproved).map(([c, v]) => [c, v / traffic.visitors])) : null,
    },
    marketing: {
      newContent: await q(`SELECT count(*) n FROM articles WHERE published_at >= $1 AND published_at < $2`),
      videosPublished: await q(`SELECT count(*) n FROM social_posts WHERE platform IN ('youtube','tiktok') AND published_at >= $1 AND published_at < $2`),
      socialPosts: await q(`SELECT count(*) n FROM social_posts WHERE published_at >= $1 AND published_at < $2`),
      emailPerformance: ctx.env.SMTP_PASSWORD ? 'see email provider stats' : 'email not configured',
      searchImpressions: ctx.env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS ? 'see Search Performance agent' : 'Search Console not connected',
      advertisingExpenditure: fin.expenses.marketing ?? {},
    },
    aiAgents: { ...agents, failedTasks: failedRecent, pendingDependencies: waiting },
    ownerActions: actions,
    next24Hours: { plannedTasks: upcoming },
    dataNote: 'All figures come from recorded data. Zero means nothing was recorded, not an estimate.',
  };
  await ctx.db.query(
    `INSERT INTO financial_reports (period, period_start, report) VALUES ('daily', $1, $2)
     ON CONFLICT (period, period_start) DO UPDATE SET report=EXCLUDED.report, generated_at=now()`, [p.label, JSON.stringify(report)]);
  let delivered = 'dashboard';
  if (ctx.env.OWNER_NOTIFY_WEBHOOK_URL) {
    const res = await fetch(ctx.env.OWNER_NOTIFY_WEBHOOK_URL, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ type: 'daily_report', date: p.label, outstandingOwnerActions: actions.outstanding, report }), signal: AbortSignal.timeout(15_000) });
    delivered = res.ok ? 'dashboard+webhook' : `dashboard (webhook HTTP ${res.status})`;
  }
  await ctx.db.query(`UPDATE owner_actions SET notified_at=now() WHERE status='open' AND notified_at IS NULL AND urgency='normal'`);
  return { reportDate: p.label, delivered, outstandingOwnerActions: actions.outstanding };
};

// ─── A01 CEO: deterministic prioritisation of what other agents found ───
export const ceo: AgentHandler = async (ctx) => {
  const priorities: { priority: number; item: string }[] = [];
  const actions = await ownerActionSummary(ctx.db);
  for (const a of actions.items.filter((x) => x.urgency !== 'normal')) priorities.push({ priority: 1, item: `Owner action (${a.urgency}): ${a.title}` });
  const cat = await catalogueCounts(ctx.db);
  if (cat.approved_affiliate_products === 0) priorities.push({ priority: 2, item: 'No approved affiliate products yet: affiliate approvals are the critical path to first revenue.' });
  if (cat.needs_review_products > 0) priorities.push({ priority: 3, item: `${cat.needs_review_products} products need review.` });
  const waiting = Number((await ctx.db.query(`SELECT count(*) n FROM agent_definitions WHERE state='waiting_dependency'`)).rows[0].n);
  if (waiting) priorities.push({ priority: 3, item: `${waiting} agents are waiting for credentials or approvals.` });
  const failed = Number((await ctx.db.query(`SELECT count(*) n FROM agent_definitions WHERE state='failed'`)).rows[0].n);
  if (failed) priorities.push({ priority: 1, item: `${failed} agents are in failed state.` });
  priorities.sort((a, b) => a.priority - b.priority);
  await ctx.setState({ priorities, at: ctx.now.toISOString() });
  return { priorities };
};
