import type { AgentHandler } from '../context.js';

/**
 * Analysis agents that read only first-party data (S21, S23, S24, S16).
 * None of them change prices, rankings or money; they record findings and raise owner actions.
 */

// ─── A48 Payment Reconciliation (S15.10, S23) ───
export const paymentReconciliation: AgentHandler = async (ctx) => {
  // A paid order must be backed by a verified capture of the same amount and currency.
  const unbacked = (await ctx.db.query(`
    SELECT o.id, o.total::float total, o.currency_code FROM orders o
     WHERE o.paid_at IS NOT NULL AND NOT o.is_synthetic AND NOT EXISTS (
       SELECT 1 FROM payment_events e WHERE e.order_id=o.id AND e.signature_verified
          AND e.event_type IN ('CAPTURE_RESPONSE','PAYMENT.CAPTURE.COMPLETED')
          AND e.currency_code=o.currency_code AND abs(e.amount - o.total) < 0.005)
     ORDER BY o.paid_at DESC LIMIT 200`)).rows;
  for (const o of unbacked) {
    await ctx.ownerAction({ kind: 'risk', urgency: 'critical', title: `Paid order ${o.id.slice(0, 8)} has no matching verified capture`, service: 'PayPal',
      reason: `Order total ${o.total} ${o.currency_code} is marked paid but no verified capture for that amount was found.`, dedupeKey: `a48-unbacked-${o.id}`,
      recommendedResponse: 'Check the transaction in PayPal before fulfilling. Do not ship until the payment is confirmed there.' });
  }
  const noCaptureId = Number((await ctx.db.query(`SELECT count(*) n FROM orders WHERE paid_at IS NOT NULL AND provider_capture_id IS NULL AND NOT is_synthetic`)).rows[0].n);
  const unprocessed = Number((await ctx.db.query(`SELECT count(*) n FROM payment_events WHERE signature_verified AND processed_at IS NULL AND received_at < now() - interval '1 hour'`)).rows[0].n);
  const unverified24h = Number((await ctx.db.query(`SELECT count(*) n FROM payment_events WHERE NOT signature_verified AND received_at > now() - interval '24 hours'`)).rows[0].n);
  const abandoned = Number((await ctx.db.query(`SELECT count(*) n FROM orders WHERE status IN ('created','payment_pending') AND created_at < now() - interval '24 hours'`)).rows[0].n);
  const totals = (await ctx.db.query(`SELECT o.currency_code currency, count(*)::int orders, sum(o.total)::float paid,
      (SELECT coalesce(sum(e.amount),0)::float FROM payment_events e WHERE e.signature_verified AND e.event_type='PAYMENT.CAPTURE.REFUNDED'
         AND e.currency_code=o.currency_code AND e.received_at > now() - interval '30 days') refunded
     FROM orders o WHERE o.paid_at > now() - interval '30 days' AND NOT o.is_synthetic GROUP BY 1 ORDER BY 1`)).rows;
  if (unverified24h > 0) await ctx.log('warn', 'webhook events with unverified signatures were ignored', { count: unverified24h });
  if (unprocessed > 0) await ctx.log('warn', 'verified payment events not processed after 1 hour', { count: unprocessed });
  const out = { unbackedPaidOrders: unbacked.length, paidWithoutCaptureId: noCaptureId, unprocessedVerifiedEvents: unprocessed, unverifiedEvents24h: unverified24h, abandonedCheckouts: abandoned, last30Days: totals };
  await ctx.setState(out);
  return out;
};

// ─── A22 Commission Optimisation (S6, S23): advisory only, never changes rankings ───
export const commissionOptimisation: AgentHandler = async (ctx) => {
  const programmes = (await ctx.db.query(`
    SELECT ap.id, ap.name, ap.status, ap.commission_rate::float rate, ap.categories,
      (SELECT count(*)::int FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id WHERE o.programme_id=ap.id AND k.clicked_at > now() - interval '90 days') clicks,
      (SELECT coalesce(sum(amount) FILTER (WHERE status IN ('approved','paid')),0)::float FROM commissions c WHERE c.programme_id=ap.id AND c.event_at > now() - interval '90 days') approved,
      (SELECT coalesce(sum(amount) FILTER (WHERE status='pending'),0)::float FROM commissions c WHERE c.programme_id=ap.id AND c.event_at > now() - interval '90 days') pending,
      (SELECT count(*) FILTER (WHERE status='reversed')::float / nullif(count(*) FILTER (WHERE status<>'pending'),0) FROM commissions c WHERE c.programme_id=ap.id AND c.event_at > now() - interval '90 days') reversal_rate
     FROM affiliate_programmes ap WHERE ap.status IN ('approved','integrated') ORDER BY ap.name`)).rows;
  const perProgramme = programmes.map((p) => ({ programme: p.name, clicks90d: p.clicks, approved90d: p.approved, pending90d: p.pending,
    epcApproved: p.clicks ? +(p.approved / p.clicks).toFixed(4) : null, reversalRate: p.reversal_rate == null ? null : +Number(p.reversal_rate).toFixed(3) }));
  // Categories where we earn and where an unapplied programme publishes a higher rate than our best live one.
  const opportunities = (await ctx.db.query(`
    WITH live AS (SELECT unnest(categories) cat, max(commission_rate) best FROM affiliate_programmes WHERE status IN ('approved','integrated') AND commission_rate IS NOT NULL GROUP BY 1)
    SELECT ap.name, cat, ap.commission_rate::float rate, live.best::float current_best, ap.verified_at IS NOT NULL verified
      FROM affiliate_programmes ap CROSS JOIN LATERAL unnest(ap.categories) cat JOIN live USING (cat)
     WHERE ap.status IN ('research_candidate','verifying','eligible','ready_to_apply') AND ap.commission_rate > live.best
     ORDER BY ap.commission_rate - live.best DESC LIMIT 20`)).rows;
  const out = { programmes: perProgramme, higherRateCandidates: opportunities,
    note: 'Advisory only. Rankings shown to customers are never changed by commission (S9). Unverified rates must be checked on the official programme page first.' };
  await ctx.setState(out);
  return out;
};

// ─── A27 Internal Linking (S16): related products from the live catalogue ───
export const internalLinking: AgentHandler = async (ctx) => {
  const started = (await ctx.db.query(`SELECT clock_timestamp() t`)).rows[0].t;
  const r = await ctx.db.query(`
    WITH live AS (
      SELECT p.id, p.category_id, p.brand_id, min(o.price) price
        FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active'
       WHERE p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic AND p.category_id IS NOT NULL GROUP BY 1,2,3),
    pairs AS (
      SELECT a.id product_id, b.id related_id,
             CASE WHEN a.brand_id IS NOT NULL AND a.brand_id=b.brand_id THEN 'same_brand_category'
                  WHEN b.price < a.price * 0.9 THEN 'cheaper_alternative' ELSE 'same_category' END reason,
             (CASE WHEN a.brand_id IS NOT NULL AND a.brand_id=b.brand_id THEN 1 ELSE 0 END) + 1.0 / (1 + abs(ln(greatest(b.price,0.01) / greatest(a.price,0.01)))) score,
             row_number() OVER (PARTITION BY a.id ORDER BY (CASE WHEN a.brand_id=b.brand_id THEN 1 ELSE 0 END) DESC, abs(ln(greatest(b.price,0.01) / greatest(a.price,0.01)))) rn
        FROM live a JOIN live b ON a.category_id=b.category_id AND a.id<>b.id)
    INSERT INTO product_links (product_id, related_id, reason, score, computed_at)
    SELECT product_id, related_id, reason, score, clock_timestamp() FROM pairs WHERE rn <= 6
    ON CONFLICT (product_id, related_id) DO UPDATE SET reason=EXCLUDED.reason, score=EXCLUDED.score, computed_at=EXCLUDED.computed_at`);
  const removed = await ctx.db.query(`DELETE FROM product_links WHERE computed_at < $1`, [started]);
  const out = { linksWritten: r.rowCount ?? 0, staleRemoved: removed.rowCount ?? 0,
    productsWithLinks: Number((await ctx.db.query(`SELECT count(DISTINCT product_id) n FROM product_links`)).rows[0].n) };
  await ctx.setState(out);
  return out;
};

// ─── A50 Business Intelligence (S21): weekly first-party insights ───
export const businessIntelligence: AgentHandler = async (ctx) => {
  const q = async (sql: string) => (await ctx.db.query(sql)).rows;
  const out = {
    week: ctx.now.toISOString().slice(0, 10),
    zeroResultSearches: await q(`SELECT lower(query) query, count(*)::int n FROM search_history WHERE results=0 AND searched_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    topSearches: await q(`SELECT lower(query) query, count(*)::int n FROM search_history WHERE searched_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    clicksByCategory: await q(`SELECT coalesce(c.name,'Uncategorised') category, count(*)::int clicks FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id JOIN products p ON p.id=o.product_id
                                LEFT JOIN categories c ON c.id=p.category_id WHERE k.clicked_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    visitorsByCountry: await q(`SELECT coalesce(country_code,'??') country, count(DISTINCT session_id)::int sessions FROM analytics_events WHERE occurred_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    toolUse: await q(`SELECT props->>'tool' tool, count(*)::int n FROM analytics_events WHERE event='tool_use' AND occurred_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`),
    catalogueGaps: await q(`SELECT c.name category, count(p.id) FILTER (WHERE p.status='active')::int active FROM categories c LEFT JOIN products p ON p.category_id=c.id
                             WHERE c.parent_id IS NULL GROUP BY 1 ORDER BY 2 ASC LIMIT 10`),
  };
  await ctx.setState(out);
  return out;
};

// ─── A51 Conversion Optimisation (S24): funnel measurement; experiments need traffic first ───
export const conversion: AgentHandler = async (ctx) => {
  const funnel = (await ctx.db.query(`
    SELECT coalesce(source,'direct') source, count(DISTINCT session_id)::int sessions,
           count(DISTINCT session_id) FILTER (WHERE event='search')::int searched,
           count(DISTINCT session_id) FILTER (WHERE event='tool_use')::int used_tool,
           count(DISTINCT session_id) FILTER (WHERE event='checkout_start')::int started_checkout
      FROM analytics_events WHERE occurred_at > now() - interval '28 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 20`)).rows;
  const sessions = funnel.reduce((s, r) => s + r.sessions, 0);
  const clicks = Number((await ctx.db.query(`SELECT count(DISTINCT session_id) n FROM affiliate_clicks WHERE clicked_at > now() - interval '28 days'`)).rows[0].n);
  const paid = Number((await ctx.db.query(`SELECT count(*) n FROM orders WHERE paid_at > now() - interval '28 days' AND NOT is_synthetic`)).rows[0].n);
  // 24 Dec (agents as one team): the quote request form is the B2B conversion; its steps come from funnel_daily (PR 120).
  const rfq = Object.fromEntries((await ctx.db.query(`SELECT step, sum(n)::int n FROM funnel_daily WHERE step LIKE 'rfq_%' AND day > (now() - interval '28 days')::date GROUP BY 1`)).rows.map((r) => [r.step, r.n]));
  const rfqViews = Number((await ctx.db.query(`SELECT coalesce(sum(views),0)::int n FROM page_views_daily WHERE path='/rfq/new' AND source <> 'internal' AND day > (now() - interval '28 days')::date`)).rows[0].n);
  const out = {
    rfqForm28d: { views: rfqViews, starts: rfq.rfq_form_start ?? 0, posted: rfq.rfq_submit_ok ?? 0, errors: rfq.rfq_submit_error ?? 0,
      startRate: rfqViews ? +((rfq.rfq_form_start ?? 0) / rfqViews).toFixed(3) : null, postRate: rfq.rfq_form_start ? +((rfq.rfq_submit_ok ?? 0) / rfq.rfq_form_start).toFixed(3) : null },
    sessions28d: sessions, outboundClickSessions28d: clicks, paidOrders28d: paid,
    clickThroughRate: sessions ? +(clicks / sessions).toFixed(4) : null, bySource: funnel,
    experiments: sessions < 2000 ? 'not started: fewer than 2,000 sessions in 28 days, too little traffic for a reliable test' : 'eligible: propose a test in Admin before running',
  };
  await ctx.setState(out);
  return out;
};
