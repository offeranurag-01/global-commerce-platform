import { CronExpressionParser } from 'cron-parser';
import { gapKeyword } from './finder.js';
import { readGrowthResearch } from './growth-research.js';
import { financeSummary, catalogueCounts, trafficSummary, agentSummary, ownerActionSummary, sendMail, smtpConfig, agentEveningReport, agentEveningLines, campaignVisitLine } from '@gacp/db';
import { chainGaps, chainLines, chainOpen } from './chain.js';
import { campaignReport, campaignUpkeep } from './campaigns.js';
import { creatorApplicationLines } from './creator-applications.js';
import type { AgentHandler } from '../context.js';
import { procurementReport, gmvTotals } from './procurement.js';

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
  const procurement = await procurementReport(ctx.db, p);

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
    procurement: procurement.data,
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

  // Agent watchdog (owner 16 Dec: "handle all agents to do their work and report"): every enabled agent whose latest run
  // failed is queued once more today (the tick's own retries were already used), and listed in the email.
  const status = (await ctx.db.query(`SELECT d.code, d.name, d.state, d.paused, d.enabled, d.unmet_requirements, d.schedule, d.timezone,
        (SELECT max(r.started_at) FROM agent_runs r WHERE r.agent_code=d.code) last_started,
        (SELECT r.status FROM agent_runs r WHERE r.agent_code=d.code ORDER BY r.started_at DESC LIMIT 1) last_status,
        (SELECT left(r.error, 160) FROM agent_runs r WHERE r.agent_code=d.code ORDER BY r.started_at DESC LIMIT 1) last_error,
        (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.started_at > now() - interval '24 hours') runs24,
        (SELECT count(*)::int FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' AND r.started_at > now() - interval '24 hours') fails24,
        (SELECT left(r.error, 160) FROM agent_runs r WHERE r.agent_code=d.code AND r.status='failed' AND r.started_at > now() - interval '24 hours' ORDER BY r.started_at DESC LIMIT 1) fail_error
      FROM agent_definitions d ORDER BY d.code`)).rows;
  const active = (a: Record<string, any>) => a.enabled && !a.paused && a.state !== 'waiting_dependency' && a.state !== 'disabled';
  const rerun: string[] = [];
  for (const a of status) {
    if (!active(a) || a.last_status !== 'failed' || a.code === 'A60') continue;
    await ctx.enqueueTask(a.code, 'run_now', { reason: 'A60 watchdog: last run failed' }, `a60-rerun-${a.code}-${p.label}`);
    rerun.push(a.code);
  }

  // Daily email to the owner (08:30 IST), so the numbers reach them without opening Admin.
  const to = (ctx.env.OWNER_REPORT_EMAIL ?? ctx.env.ADMIN_BOOTSTRAP_EMAIL ?? '').trim();
  let emailed = 'no recipient (set OWNER_REPORT_EMAIL)';
  if (to && smtpConfig(ctx.env)) {
    const monthIso = new Date(Date.UTC(ctx.now.getUTCFullYear(), ctx.now.getUTCMonth(), 1)).toISOString().slice(0, 10);
    // 24 Dec (owner "Check" on the 23 Dec report): the December USD 5,000 revenue target was closed on 23 Dec, so the revenue line
    // only shows a target while business_targets.monthly_revenue_usd is above 0. The target in force is order value (GMV).
    const revTarget = Number((await ctx.db.query(`SELECT value::float v FROM business_targets WHERE key='monthly_revenue_usd'`)).rows[0]?.v ?? 0);
    const rev = revTarget > 0 ? (await ctx.db.query(`SELECT target::float target, actual::float actual, detail FROM monthly_targets WHERE month=$1 AND metric='revenue_usd'`, [monthIso])).rows[0] : undefined;
    const gmvTarget = Number((await ctx.db.query(`SELECT value::float v FROM business_targets WHERE key='gmv_target_2027_01'`)).rows[0]?.v ?? 0);
    const usdOf = (g: Awaited<ReturnType<typeof gmvTotals>>) => g.find((x) => x.currency === 'USD')?.total ?? 0;
    const jan = { from: new Date(Date.UTC(2027, 0, 1)), to: new Date(Date.UTC(2027, 1, 1)) };
    const inJan = p.to > jan.from;
    const gmvJan = gmvTarget > 0 && inJan ? usdOf(await gmvTotals(ctx.db, jan.from, new Date(Math.min(jan.to.getTime(), p.to.getTime())))) : 0;
    const gmvMonth = usdOf(await gmvTotals(ctx.db, new Date(monthIso), p.to));
    const money0 = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 0 });
    const targetLine = gmvTarget > 0
      ? `TARGET (you, 23 Dec): USD ${money0(gmvTarget)} of order value (GMV) in January 2027, from any number of orders; deals from the first week of January. ${inJan ? `January so far: USD ${money0(gmvJan)} (${(gmvJan / gmvTarget * 100).toFixed(1)}%).` : `January has not started; GMV this month so far: USD ${money0(gmvMonth)}.`} GMV is order value, not our revenue.`
      : null;
    const ads = (await ctx.db.query(`SELECT to_char(day,'YYYY-MM-DD') d, spend::float spend, clicks, link_clicks, impressions, cpc::float cpc FROM ad_spend_daily WHERE day >= $1::date - 1 ORDER BY day`, [ctx.now.toISOString().slice(0, 10)])).rows;
    const paidOrders = await q(`SELECT count(*) n FROM orders WHERE paid_at >= $1 AND paid_at < $2 AND NOT is_synthetic AND status NOT IN ('cancelled')`);
    // Owner item 15: actual orders, revenue and contribution margin per order, yesterday and month to date. Margin = what the
    // buyer paid for the goods (after discounts) minus each line's recorded unit cost (supplier, delivery, fees, provisions).
    const marginRows = async (from: string | Date) => (await ctx.db.query(`SELECT o.id, o.currency_code c, o.status, o.total::float total, o.discount::float discount,
        sum(i.unit_price * i.quantity)::float goods, sum(i.unit_cost * i.quantity)::float cost, bool_or(i.unit_cost IS NULL) missing
      FROM orders o JOIN order_items i ON i.order_id=o.id WHERE o.paid_at >= $1 AND o.paid_at < $2 AND NOT o.is_synthetic
      GROUP BY o.id ORDER BY o.paid_at`, [from, p.to])).rows as { id: string; c: string; status: string; total: number; discount: number; goods: number; cost: number | null; missing: boolean }[];
    const orderMargin = (o: Awaited<ReturnType<typeof marginRows>>[number]) => o.missing || o.cost == null ? null : Math.round((o.goods - o.discount - o.cost) * 100) / 100;
    const dayOrders = await marginRows(p.from);
    const mtdOrders = await marginRows(new Date(Date.UTC(ctx.now.getUTCFullYear(), ctx.now.getUTCMonth(), 1)));
    const marginSum = (rows: typeof dayOrders) => {
      const by: Record<string, { n: number; revenue: number; margin: number; unknown: number }> = {};
      for (const o of rows) {
        const b = (by[o.c.trim()] ??= { n: 0, revenue: 0, margin: 0, unknown: 0 }); b.n++; b.revenue += o.total;
        const m = orderMargin(o); if (m == null) b.unknown++; else b.margin += m;
      }
      return Object.entries(by).map(([c, b]) => `${b.n} order(s), revenue ${c} ${b.revenue.toFixed(2)}, contribution margin ${c} ${b.margin.toFixed(2)}${b.revenue ? ` (${Math.round((b.margin / b.revenue) * 100)}%)` : ''}${b.unknown ? `; ${b.unknown} without a recorded cost` : ''}`).join(' | ') || 'none';
    };
    const orderLines = dayOrders.slice(0, 20).map((o) => {
      const m = orderMargin(o);
      return `    ${o.id.slice(0, 8).toUpperCase()} ${o.status}: paid ${o.c.trim()} ${o.total.toFixed(2)}, est. cost ${o.cost == null ? 'not recorded' : `${o.c.trim()} ${o.cost.toFixed(2)}`}, margin ${m == null ? 'unknown' : `${o.c.trim()} ${m.toFixed(2)} (${o.goods ? Math.round((m / o.goods) * 100) : 0}%)`}`;
    });
    const fmt = (o: Record<string, number>) => Object.entries(o ?? {}).map(([c, v]) => `${c} ${Number(v).toFixed(2)}`).join(', ') || '0';
    const t = traffic as Record<string, any>;
    // 22 Dec: event-driven agents (orders, tickets, refunds) and weekly agents not due in the last 24 h are not "idle".
    const { idle, onDemand } = agentsNotRun(status.filter(active), ctx.now);
    const gaps = ((await ctx.db.query(`SELECT value FROM system_settings WHERE key='tick_gaps'`)).rows[0]?.value ?? [] as { from: string; to: string; minutes: number }[])
      .filter((g: { to: string }) => new Date(g.to).getTime() > ctx.now.getTime() - 86_400_000);
    const metaBlock = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='meta_blocked'`)).rows[0]?.value as { since?: string; error?: string } | undefined;
    // Owner's rectification checklist, section 11: one scorecard. "n/a" = not tracked yet; never an estimate.
    const na = 'n/a until tracked';
    const one = async (sql: string, args: unknown[] = [p.from, p.to]) => (await ctx.db.query(sql, args)).rows[0] ?? {};
    const pvd = await one(`SELECT coalesce(sum(views) FILTER (WHERE source <> 'internal'),0)::int visits, coalesce(sum(views) FILTER (WHERE source <> 'internal' AND country_code='US'),0)::int us,
        coalesce(sum(views) FILTER (WHERE path LIKE '/p/%'),0)::int product_views
        FROM page_views_daily WHERE day >= $1::date AND day < $2::date`);
    const srch = await one(`SELECT count(*)::int total, count(*) FILTER (WHERE results=0)::int zero FROM search_history WHERE searched_at >= $1 AND searched_at < $2`);
    // Owner 17 Dec item 13: the day's unsuccessful searches, each with what A62 (Product Finder) did about it.
    const zeroQ = (await ctx.db.query(`SELECT lower(trim(query)) q, count(*)::int n FROM search_history WHERE results=0 AND searched_at >= $1 AND searched_at < $2
        GROUP BY 1 ORDER BY 2 DESC, 1 LIMIT 10`, [p.from, p.to])).rows as { q: string; n: number }[];
    const gapRows = zeroQ.length ? (await ctx.db.query(`SELECT keyword, status, attempts, supplier_found, cardinality(supplier_added)::int added, last_error FROM product_gaps WHERE keyword = ANY($1)`,
        [zeroQ.map((z) => gapKeyword(z.q))])).rows as { keyword: string; status: string; attempts: number; supplier_found: number; added: number; last_error: string | null }[] : [];
    const gapText = (g?: (typeof gapRows)[number]) => !g ? 'not picked up yet (A62 runs hourly)'
      : g.status === 'stocked' ? 'now in the catalogue'
      : g.status === 'added' ? `${g.added} supplier item(s) added, importing`
      : g.status === 'not_found' ? `no US supplier match after ${g.attempts} tries (on your list)`
      : g.last_error ? `supplier search failed: ${g.last_error.slice(0, 80)}`
      : g.attempts ? `searched ${g.attempts}x, no match yet` : 'queued for supplier search';
    const zeroLines = zeroQ.map((z) => `    "${z.q.slice(0, 60)}" x${z.n}: ${gapText(gapRows.find((g) => g.keyword === gapKeyword(z.q)))}`);
    const checkoutLive = ctx.env.PAYPAL_ENV === 'live' && ctx.env.PAYPAL_LIVE_ENABLED === 'true';
    const ready = await one(`SELECT count(*) FILTER (WHERE model IN ('dropship','print_on_demand','digital') AND price > 0 AND cost_breakdown IS NOT NULL)::int own,
        count(*) FILTER (WHERE model='affiliate' AND tracked_url IS NOT NULL)::int partner
        FROM offers WHERE status='active' AND availability='in_stock' AND NOT is_synthetic`, []);
    const ord = await one(`SELECT count(*)::int started, count(*) FILTER (WHERE paid_at IS NOT NULL)::int paid FROM orders WHERE NOT is_synthetic AND created_at >= $1 AND created_at < $2`);
    const aiUsd = Number((await one(`SELECT coalesce(sum(cost_usd),0)::float usd FROM agent_costs WHERE incurred_at >= $1 AND incurred_at < $2`)).usd ?? 0);
    // 22 Dec: which agents spent the AI budget, the approved daily cap, and which agents the cap stopped.
    const aiByAgent = (await ctx.db.query(`SELECT agent_code, sum(cost_usd)::float usd FROM agent_costs WHERE incurred_at >= $1 AND incurred_at < $2 GROUP BY 1 ORDER BY 2 DESC LIMIT 8`, [p.from, p.to])).rows as { agent_code: string; usd: number }[];
    const aiCap = Number((await ctx.db.query(`SELECT amount::float a FROM budgets WHERE key='ai_daily_usd'`)).rows[0]?.a ?? 0);
    const pausedLog = ((await ctx.db.query(`SELECT value FROM system_settings WHERE key='budget_paused_log'`)).rows[0]?.value ?? {}) as Record<string, Record<string, string>>;
    const stopped = new Map<string, string>();
    for (const day of Object.values(pausedLog)) for (const [c, at] of Object.entries(day)) if (at >= new Date(p.from).toISOString() && at < new Date(p.to).toISOString() && !stopped.has(c)) stopped.set(c, at);
    const budgetPaused = [...stopped].map(([c, at]) => `${c} from ${new Date(at).toLocaleTimeString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit' })} IST`);
    const adInr = Number(ads.find((a) => a.d === p.label)?.spend ?? 0);
    const conv = Number(t.affiliateConversions ?? 0);
    const done = (await ctx.db.query(`SELECT agent_code, count(*)::int n FROM agent_runs WHERE status='succeeded' AND started_at >= $1 AND started_at < $2 GROUP BY 1 ORDER BY 2 DESC LIMIT 12`, [p.from, p.to])).rows;
    const pct = (a: number, b: number) => (b ? `${((a / b) * 100).toFixed(1)}%` : na);
    const scorecard = [
      `SCORECARD yesterday (your checklist, section 11):`,
      `  Genuine visits ${pvd.visits ?? 0} (US ${pvd.us ?? 0}); product page views ${pvd.product_views ?? 0}.`,
      `  Site searches ${srch.total ?? 0}, with zero results ${srch.zero ?? 0}.`,
      ...(zeroLines.length ? ['  Unsuccessful searches (top 10) and what the Product Finder did:', ...zeroLines] : []),
      `  Purchase-ready products: partner offers with a live link ${ready.partner ?? 0}; own products ${checkoutLive ? ready.own ?? 0 : `0 (${ready.own ?? 0} priced, checkout not live)`}.`,
      `  Checkout starts per product view ${pct(Number(ord.started ?? 0), Number(pvd.product_views ?? 0))} (no cart: Buy now goes straight to checkout); checkout completion ${pct(Number(ord.paid ?? 0), Number(ord.started ?? 0))}.`,
      `  Affiliate clicks ${t.affiliateClicks ?? 0}; affiliate conversions ${conv}; approved commissions ${fmt(fin.commissionsApproved)}.`,
      `  Direct sales ${paidOrders} (${fmt(fin.directRevenue)}).`,
      `  Ad spend Rs ${adInr.toFixed(2)}; AI cost $${aiUsd.toFixed(2)}; CAC ${paidOrders + conv ? `Rs ${(adInr / (paidOrders + conv)).toFixed(2)} per sale` : na}.`,
      `  AI cost by agent: ${aiByAgent.map((a) => `${a.agent_code} $${a.usd.toFixed(2)}`).join(', ') || 'none'}. Approved daily AI cap $${aiCap.toFixed(2)}.${budgetPaused.length ? ` Stopped by the cap (until 5:30 AM IST): ${budgetPaused.join(', ')}. Customer, order and outreach agents are never stopped by it.` : ''}`,
      `  Operating profit (recorded income minus recorded costs) ${fmt(fin.operatingProfit)}; contribution margin per order below.`,
      `  ORDERS yesterday: ${marginSum(dayOrders)}. Month to date: ${marginSum(mtdOrders)}.`,
      ...orderLines,
      `  Agent tasks completed: ${done.map((d) => `${d.agent_code} ${d.n}`).join(', ') || 'none recorded'}.`,
    ];
    // Owner 17 Dec 2026 14:37 UTC: agents keep finding new promotion channels and earning ideas; report what was found and what brought visitors.
    const ideaState = ((await ctx.db.query(`SELECT persistent_state->'ideas' v FROM agent_definitions WHERE code='A37'`)).rows[0]?.v ?? null) as
      { day?: string; items?: { division: string; type: string; idea: string; cost?: string; url: string }[] } | null;
    const chan = (await ctx.db.query(`SELECT source, sum(views)::int n FROM page_views_daily WHERE day >= $1::date AND day < $2::date
        AND source NOT IN ('internal','direct') GROUP BY 1 ORDER BY 2 DESC LIMIT 12`, [p.from, p.to])).rows as { source: string; n: number }[];
    const ideasBlock = [
      'NEW CHANNELS AND EARNING IDEAS TESTED, AND WHAT WORKED:',
      `  Visits yesterday from each channel other than direct: ${chan.map((c) => `${c.source} ${c.n}`).join(', ') || 'none recorded'}. A channel with 0 is not working yet.`,
      ...(ideaState?.items?.length ? [`  New ideas found by web research on ${ideaState.day} (ideas only; nothing is signed up, paid or sent without your OK; your open actions list has them too):`,
        ...ideaState.items.map((i) => `    [${i.division} · ${i.type}] ${i.idea} (${i.cost || 'cost not stated'}) ${i.url}`)] : ['  No new ideas recorded yet (A37 researches once a day).']),
    ];
    // A63 Growth Research (owner 21 Dec 2026): the last 24 hours of findings and what its AI spend has brought back so far.
    const gr = await readGrowthResearch(ctx.db).catch(() => null);
    const gr24 = (gr?.findings ?? []).filter((f) => Date.parse(f.at) > ctx.now.getTime() - 86400_000);
    const a63Day = Number((await ctx.db.query(`SELECT coalesce(sum(cost_usd),0)::float s FROM agent_costs WHERE agent_code='A63' AND incurred_at >= now() - interval '24 hours'`)).rows[0].s);
    const researchBlock = gr ? [
      'GROWTH RESEARCH (A63: our data and new ideas daily, web research weekly; ideas only, nothing is signed up, paid or sent without your OK):',
      `  AI spend last 24 h $${a63Day.toFixed(2)}. Since ${String(gr.roi?.since ?? '').slice(0, 10) || 'start'}: $${(gr.roi?.spendUsd ?? 0).toFixed(2)} spent; its keywords brought ${gr.roi?.prospects ?? 0} buyer prospects, ${gr.roi?.contacted ?? 0} contacted, ${gr.roi?.replies ?? 0} replies, ${gr.roi?.signups ?? 0} sign-ups, ${gr.roi?.requests ?? 0} shopper or RFQ requests. 7 days with no results halves its AI limit. Hard cap: $7 a calendar month (you, 22 Dec).`,
      ...((gr.ideas ?? []).filter((i) => Date.parse(i.at) > ctx.now.getTime() - 86400_000).map((i) => `  IDEA: ${i.idea} First step: ${i.how} Expect: ${i.firstResult} (${i.cost || 'cost not stated'})`)),
      ...gr24.map((f) => `  WEB [${f.topic}] ${f.title}: ${f.action} (${f.cost || 'cost not stated'}) ${f.url}`),
      `  Demand keywords handed to A37 and A62: ${(gr.demandKeywords ?? []).slice(0, 10).map((k) => k.keyword).join(', ') || 'none yet'}.`,
    ] : [];
    const lines = [
      `BuySense daily report for ${p.label} (IST). All figures are recorded data; 0 means nothing was recorded.`,
      ...(targets.north_star_valuation_usd ? [`NORTH STAR (your goal, 17 Dec): a $${(targets.north_star_valuation_usd / 1e9).toFixed(0)} billion company by Dec 2027. Every agent reads it in the team signals; spend caps and your approvals are unchanged.`] : []),
      ...(metaBlock ? ['', `ALERT: Meta API blocked since ${new Date(metaBlock.since ?? ctx.now).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })} IST. Facebook/Instagram posts and the ads agent are on hold until you confirm your account on developers.facebook.com. Meta says: ${String(metaBlock.error ?? '').slice(0, 200)}`] : []),
      '',
      ...(targetLine ? [targetLine] : []),
      `REVENUE ${monthIso.slice(0, 7)}: ${rev ? `$${rev.actual.toFixed(2)} of $${rev.target.toFixed(0)}; $${Number(rev.detail?.neededPerDay ?? 0).toFixed(0)}/day needed for the remaining ${rev.detail?.daysLeft ?? '?'} days; projection $${Number(rev.detail?.projectedUsd ?? 0).toFixed(0)}` : revTarget > 0 ? 'not computed yet' : 'no revenue target (the December USD 5,000 target was closed on 23 Dec); commissions and margin below'}.`,
      `Commissions yesterday: approved ${fmt(fin.commissionsApproved)}; pending ${fmt(fin.commissionsPending)}. Month to date: approved ${fmt(mtd.commissionsApproved)}; pending ${fmt(mtd.commissionsPending)}; reversed ${fmt(mtd.commissionsReversed)}.`,
      `Paid orders yesterday: ${paidOrders}. Direct revenue: ${fmt(fin.directRevenue)}.`,
      '',
      ...scorecard,
      '',
      ...procurement.lines,
      '',
      ...(await chainGaps(ctx.db).then(chainLines).catch(() => ['TEAM CHAIN: not available (check failed).'])),
      '',
      ...(await campaignReport(ctx.db, ctx.now).catch(() => ['GLOBAL CAMPAIGN PERFORMANCE: not available (check failed).'])),
      await campaignVisitLine(ctx.db, p.label).catch(() => 'CAMPAIGN VISITS: not available (check failed).'),
      ...(await creatorApplicationLines(ctx.db, ctx.now).catch(() => [] as string[])),
      '',
      ...ideasBlock,
      '',
      ...(researchBlock.length ? [...researchBlock, ''] : []),
      `TRAFFIC yesterday: ${t.visits ?? 0} visits, ${t.pageViews ?? 0} page views. By source: ${(t.visitSources ?? []).map((x: { source: string; visits: number }) => `${x.source} ${x.visits}`).join(', ') || 'none'}.`,
      `Shopper clicks to partner stores: ${t.affiliateClicks ?? 0} (bots and our own clicks excluded).`,
      `ADS (Meta): ${ads.map((a) => `${a.d}: Rs ${Number(a.spend ?? 0).toFixed(2)}, ${a.impressions ?? 0} impressions, ${a.link_clicks ?? a.clicks ?? 0} link clicks${a.cpc ? `, CPC Rs ${Number(a.cpc).toFixed(2)}` : ''}`).join(' | ') || 'no spend recorded'}.`,
      `Social posts published yesterday: ${report.marketing.socialPosts}. Products published yesterday: ${report.product.newProductsPublished}; live products: ${report.product.totalActiveProducts}.`,
      '',
      `AGENTS (last 24 h): ${status.filter((a) => a.runs24 > 0).length} ran, ${status.filter((a) => a.fails24 > 0).length} had failures, ${status.filter((a) => a.state === 'waiting_dependency').length} wait on you, ${status.filter((a) => a.paused).length} paused.`,
      ...(rerun.length ? [`Re-run now because their last run failed: ${rerun.join(', ')}.`] : []),
      // 24 Dec (coordinator: "five agents had failures and the report doesn't name them"): every agent with a failure in 24 h,
      // with its count, and whether its latest run is still failing or already ran fine again.
      ...status.filter((a) => a.fails24 > 0).map((a) => `  ${a.code} ${a.name}: ${a.fails24} of ${a.runs24} runs failed; ${a.last_status === 'failed' ? 'latest run FAILED' : `latest run ${a.last_status ?? 'unknown'}`}. Last error: ${a.fail_error ?? a.last_error ?? 'not recorded'}`),
      ...(idle.length ? [`Due but did not run: ${idle.join(', ')}.`] : []),
      ...(onDemand.length ? [`Run only when there is work (an order, support ticket or refund), none yesterday: ${onDemand.join(', ')}.`] : []),
      // Owner 16 Dec: "No sleep for anyone without asking me" - every agent that is not running is listed with its reason.
      ...status.filter((a) => !active(a)).map((a) => `  OFF ${a.code} ${a.name}: ${a.paused ? 'paused: needs owner OK (Admin → Agents → Resume to restart)'
        : a.state === 'waiting_dependency' ? `waiting on ${(a.unmet_requirements ?? []).join(', ') || 'a requirement'}`
        : `disabled: ${(a.unmet_requirements ?? []).includes('handler not implemented yet') ? 'no handler' : 'switched off'}`}`),
      // Owner 24 Dec: every agent says what it did and what the result was (numbers from its run summaries only).
      ...(await agentEveningReport(ctx.db).then(agentEveningLines).catch(() => ['AGENT RESULTS: not available (check failed).'])),
      gaps.length ? `AGENT PAUSES over 30 min (host asleep or server down): ${gaps.map((g: { from: string; minutes: number }) => `${g.minutes} min from ${new Date(g.from).toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', hour: '2-digit', minute: '2-digit', day: '2-digit', month: 'short' })} IST`).join('; ')}.` : 'Agents ran without any pause over 30 min.',
      '',
      ...groupedActions(actions.items),
      '',
      'Full detail: Admin → Overview and Growth.',
    ];
    const r = await sendMail(ctx.db, ctx.env, { kind: 'owner_report', to,
      subject: `BuySense daily ${p.label}: ${rev ? `$${rev.actual.toFixed(2)} of $${rev.target.toFixed(0)}, ` : gmvTarget > 0 ? `GMV $${money0(inJan ? gmvJan : gmvMonth)} (Jan target $${money0(gmvTarget)}), ` : ''}${t.visits ?? 0} visits, ${paidOrders} orders`, text: lines.join('\n') });
    emailed = r.status;
  }
  return { reportDate: p.label, delivered, emailed, rerun, outstandingOwnerActions: actions.outstanding };

};

// ─── A01 CEO: deterministic prioritisation of what other agents found ───
export const ceo: AgentHandler = async (ctx) => {
  const priorities: { priority: number; item: string }[] = [];
  const actions = await ownerActionSummary(ctx.db);
  for (const a of actions.items.filter((x) => x.urgency !== 'normal')) priorities.push({ priority: 1, item: `Owner action (${a.urgency}): ${a.title}` });
  // 24 Dec (owner: agents work as one team): A01 checks every link of the sales chain; a stalled link comes first.
  const chain = await chainGaps(ctx.db);
  for (const line of chainLines(chain).slice(1, -1)) if (!/No link is waiting/.test(line)) priorities.push({ priority: 1, item: `Chain: ${line.trim()}` });
  // 24 Dec (owner's 75 campaigns): none may be lost, left without an agent or called active without evidence.
  const campaigns = await campaignUpkeep(ctx.db, ctx.now);
  for (const [list, what] of [[campaigns.missing, 'missing from the register'], [campaigns.withoutAgent, 'have a paused or disabled agent'],
    [campaigns.activeWithoutEvidence, 'are active with no recent work recorded'], [campaigns.overdue, 'are past their date']] as const)
    if (list.length) priorities.push({ priority: 2, item: `Campaigns ${list.join(', ')} ${what}.` });
  const cat = await catalogueCounts(ctx.db);
  if (cat.needs_review_products > 0) priorities.push({ priority: 3, item: `${cat.needs_review_products} products need review.` });
  const waiting = Number((await ctx.db.query(`SELECT count(*) n FROM agent_definitions WHERE state='waiting_dependency'`)).rows[0].n);
  if (waiting) priorities.push({ priority: 3, item: `${waiting} agents are waiting for credentials or approvals.` });
  const failed = Number((await ctx.db.query(`SELECT count(*) n FROM agent_definitions WHERE state='failed'`)).rows[0].n);
  if (failed) priorities.push({ priority: 1, item: `${failed} agents are in failed state.` });
  priorities.sort((a, b) => a.priority - b.priority);
  await ctx.setState({ priorities, chain, campaigns, at: ctx.now.toISOString() });
  return { priorities, chainOpen: chainOpen(chain), demandTopics: chain.demandTopics };
};

/** Agents that were due in the last 24 h but did not run, and event-driven agents (listed apart, not as failures). */
export function agentsNotRun(agents: { code: string; schedule: string; timezone?: string | null; runs24: number; last_started: Date | string | null }[], now: Date) {
  const idle: string[] = [], onDemand: string[] = [];
  for (const a of agents) {
    if (a.runs24 > 0) continue;
    if (!a.schedule || a.schedule === 'event') { onDemand.push(a.code); continue; }
    let due: Date | null = null;
    try { due = CronExpressionParser.parse(a.schedule, { tz: a.timezone ?? 'UTC', currentDate: new Date(now.getTime() - 3_600_000) }).prev().toDate(); } catch { due = null; }
    // Last due time at least an hour ago (time for a late tick), within the last 24 h, and no run since then.
    if (!due || due.getTime() < now.getTime() - 86_400_000) continue;
    if (!a.last_started || new Date(a.last_started).getTime() < due.getTime()) idle.push(a.code);
  }
  return { idle, onDemand };
}

/** Open owner actions, each distinct one once, with how many times it was raised (22 Dec: 99 open with repeats). */
export function groupedActions(items: { title: string; urgency: string; created_at: Date | string }[]): string[] {
  const key = (t: string) => t.replace(/\b\d{4}-\d{2}-\d{2}\b/g, '').replace(/\(\d+\)/g, '').replace(/\s+/g, ' ').trim().toLowerCase();
  const groups = new Map<string, { title: string; urgency: string; n: number; first: Date }>();
  for (const a of items) {
    const k = key(a.title); const g = groups.get(k);
    if (g) { g.n++; if (new Date(a.created_at) < g.first) g.first = new Date(a.created_at); }
    else groups.set(k, { title: a.title, urgency: a.urgency, n: 1, first: new Date(a.created_at) });
  }
  const list = [...groups.values()];
  const fmt = (d: Date) => d.toLocaleDateString('en-IN', { timeZone: 'Asia/Kolkata', day: '2-digit', month: 'short' });
  return [`YOUR OPEN ACTIONS: ${list.length} different things (${items.length} open entries including repeats). Most urgent first:`,
    ...list.slice(0, 12).map((g) => `  [${g.urgency}] ${g.title}${g.n > 1 ? ` (raised ${g.n} times since ${fmt(g.first)})` : ''}`),
    ...(list.length > 12 ? [`  ...and ${list.length - 12} more in Admin → Overview.`] : [])];
}
