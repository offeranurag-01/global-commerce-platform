/**
 * Procurement platform, Phase A (owner's "Autonomous CEO" mandate, 17 Dec 2026). Shared helpers used by existing agents:
 * - savePropects(): A20 / A16 write discovered suppliers and programmes to partner_prospects, with evidence. Never "partners".
 * - draftBusinessQuotes(): A40 prices BuySense's own quote on business RFQs from live own-product offers (deterministic: the
 *   site price, positive margin only). Drafts wait for the owner; nothing is emailed until the owner approves in Admin.
 * - reviewExperiments(): A61 measures running weekly experiments from real rows and asks the owner to keep or kill them.
 * - procurementReport(): the 10 items the owner asked for in the 8:30 AM email. Real rows only; 0 means none recorded.
 */
import { serviceRequestSql } from '@gacp/core';
import type pg from 'pg';
import type { AgentContext } from '../context.js';
import { acceptableContactEmail } from './outreach.js';
import { pricingReviewDue, PLANS } from '@gacp/core';
import { buyerCampaignStats } from '@gacp/db';

export type ProspectKind = 'manufacturer' | 'distributor' | 'wholesaler' | 'dropship' | 'print_on_demand' | 'affiliate_network' | 'affiliate_programme' | 'digital' | 'software' | 'other';
export interface ProspectInput {
  kind: ProspectKind; name: string; website: string; country?: string | null; categories?: string[];
  apiUrl?: string | null; feedUrl?: string | null; commission?: string | null; requirements?: string | null; fulfilment?: string | null;
  howToJoin?: string | null; sourceUrl?: string | null; network?: string | null; networkId?: string | null;
  /** Business email published on the prospect's own site (same domain) and the page showing it. */
  contactEmail?: string | null; contactSource?: string | null;
  /** Dedupe key when many prospects share one website (programmes inside a network): e.g. "awin:12345". */
  key?: string;
}
const KINDS = new Set<ProspectKind>(['manufacturer', 'distributor', 'wholesaler', 'dropship', 'print_on_demand', 'affiliate_network', 'affiliate_programme', 'digital', 'software', 'other']);
const s = (v: unknown, n: number) => { const t = String(v ?? '').replace(/[<>]/g, '').replace(/\s+/g, ' ').trim().slice(0, n); return t && !/^(n\/?a|none|not stated|unknown)$/i.test(t) ? t : null; };
const httpsUrl = (v: unknown) => { try { const u = new URL(String(v)); return u.protocol === 'https:' ? u.toString().slice(0, 500) : null; } catch { return null; } };

/** Inserts new prospects (one row per website host); existing rows keep their status and are only filled in where empty. */
export async function saveProspects(db: pg.Pool, by: string, items: ProspectInput[]): Promise<number> {
  let added = 0;
  for (const i of items) {
    const website = httpsUrl(i.website); if (!website) continue;
    const host = (i.key ?? new URL(website).hostname.replace(/^www\./, '')).toLowerCase().slice(0, 200);
    const name = s(i.name, 160); if (!name) continue;
    const kind: ProspectKind = KINDS.has(i.kind) ? i.kind : 'other';
    const cc = s(i.country, 2)?.toUpperCase(); const country = cc && /^[A-Z]{2}$/.test(cc) ? cc : null;
    const hostOnly = new URL(website).hostname.replace(/^www\./, '').toLowerCase();
    const src = httpsUrl(i.contactSource); const srcOk = !!src && (() => { const h = new URL(src).hostname.replace(/^www\./, '').toLowerCase(); return h === hostOnly || h.endsWith(`.${hostOnly}`); })();
    const email = srcOk ? acceptableContactEmail(i.contactEmail, hostOnly) : null;
    const r = await db.query(`INSERT INTO partner_prospects (kind, name, website, host, country_code, categories, api_url, feed_url, commission, requirements, fulfilment, how_to_join, source_url, network, network_id, discovered_by, contact_email, contact_source)
      VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15,$16,$17,$18)
      ON CONFLICT (host) DO UPDATE SET api_url=coalesce(partner_prospects.api_url, EXCLUDED.api_url), feed_url=coalesce(partner_prospects.feed_url, EXCLUDED.feed_url),
        commission=coalesce(partner_prospects.commission, EXCLUDED.commission), requirements=coalesce(partner_prospects.requirements, EXCLUDED.requirements),
        fulfilment=coalesce(partner_prospects.fulfilment, EXCLUDED.fulfilment), contact_email=coalesce(partner_prospects.contact_email, EXCLUDED.contact_email),
        contact_source=CASE WHEN partner_prospects.contact_email IS NULL THEN EXCLUDED.contact_source ELSE partner_prospects.contact_source END, updated_at=now()
      RETURNING (xmax = 0) inserted`,
      [kind, name, website, host, country, (i.categories ?? []).map((c) => s(c, 60)).filter(Boolean).slice(0, 8), httpsUrl(i.apiUrl), httpsUrl(i.feedUrl), s(i.commission, 200), s(i.requirements, 300),
        s(i.fulfilment, 300), s(i.howToJoin, 300), httpsUrl(i.sourceUrl), s(i.network, 60), s(i.networkId, 60), by, email, email ? src : null]);
    if (r.rows[0]?.inserted) added++;
  }
  return added;
}

/**
 * BuySense quotes on confirmed business RFQs: own-product offers (dropship / print on demand) that match the request, are in
 * stock, in the RFQ currency, at or under the buyer's max unit price, and leave a positive margin over supplier cost + delivery.
 * The quote price is the live site price (already set by the pricing engine): no discounts are invented here.
 */
export async function draftBusinessQuotes(ctx: AgentContext): Promise<{ drafted: number; rfqsChecked: number }> {
  const rfqs = (await ctx.db.query(`SELECT id, email, request_text, terms, max_price::float max_price, currency_code, country_code, quantity, company
      FROM shopping_requests WHERE kind='business' AND active AND confirmed_at IS NOT NULL AND expires_at > now() AND NOT (${serviceRequestSql()}) ORDER BY created_at LIMIT 50`)).rows;
  let drafted = 0;
  for (const r of rfqs) {
    const offers = (await ctx.db.query(`
      SELECT o.id offer_id, p.id product_id, p.title, p.slug, o.price::float price,
             (coalesce((o.cost_breakdown->'fixed'->>'supplierCost')::float, 0) + coalesce((o.cost_breakdown->'fixed'->>'shipping')::float, 0)) unit_cost,
             o.cost_breakdown IS NOT NULL has_cost, o.min_price::float min_price
        FROM offers o JOIN products p ON p.id=o.product_id
       WHERE o.status='active' AND o.availability='in_stock' AND o.model IN ('dropship','print_on_demand') AND NOT o.is_synthetic AND NOT p.is_synthetic
         AND p.status='active' AND o.currency_code=$2 AND ($3::char(2) IS NULL OR o.country_code=$3) AND ($4::numeric IS NULL OR o.price <= $4)
         AND (p.search_tsv @@ plainto_tsquery('simple', $1) OR p.title ILIKE '%' || $1 || '%')
       ORDER BY o.price LIMIT 3`, [r.terms, r.currency_code, r.country_code, r.max_price])).rows;
    for (const o of offers) {
      if (!o.has_cost || o.unit_cost <= 0) continue; // unknown cost = unknown margin: never quote blind
      const marginUnit = Math.round((o.price - o.unit_cost) * 100) / 100;
      if (marginUnit <= 0 || (o.min_price != null && o.price < o.min_price)) continue;
      const qty = Number(r.quantity ?? 1);
      const ins = await ctx.db.query(`INSERT INTO business_quotes (request_id, offer_id, product_id, quantity, currency_code, unit_price, unit_cost, total, margin)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9) ON CONFLICT (request_id, offer_id) DO NOTHING RETURNING id`,
        [r.id, o.offer_id, o.product_id, qty, r.currency_code, o.price, o.unit_cost, Math.round(o.price * qty * 100) / 100, Math.round(marginUnit * qty * 100) / 100]);
      if (!ins.rowCount) continue;
      drafted++;
      await ctx.ownerAction({ kind: 'authorisation', service: 'business_quotes', urgency: 'normal',
        title: `Approve BuySense quote: ${qty} × ${String(o.title).slice(0, 60)} for ${r.company || r.email}`,
        reason: `RFQ "${String(r.request_text).slice(0, 120)}" (${r.max_price ? `max ${r.max_price} ${r.currency_code} per unit` : "no price ceiling given"}). Our quote: ${o.price.toFixed(2)} ${r.currency_code} per unit, total ${(o.price * qty).toFixed(2)}; supplier cost + delivery ${o.unit_cost.toFixed(2)} per unit; margin ${(marginUnit * qty).toFixed(2)} ${r.currency_code}. Check the supplier has ${qty} in stock before approving.`,
        recommendedResponse: 'Admin → Procurement → Quotes: Approve sends this quote to the buyer by email (they reply to accept; you then send a PayPal payment request). Decline keeps it unsent.',
        dedupeKey: `bq-${ins.rows[0].id}` });
    }
  }
  return { drafted, rfqsChecked: rfqs.length };
}

/** Measures a metric over [from, to) from real rows. */
export async function measureMetric(db: pg.Pool, metric: string, from: string, to: string): Promise<number> {
  const q = async (sql: string) => Number((await db.query(sql, [from, to])).rows[0]?.n ?? 0);
  switch (metric) {
    case 'rfq_confirmed': return q(`SELECT count(*) n FROM shopping_requests WHERE kind='business' AND confirmed_at >= $1 AND confirmed_at < $2`);
    case 'early_access_signups': return q(`SELECT count(*) n FROM division_waitlist WHERE created_at >= $1 AND created_at < $2`);
    case 'paid_orders': return q(`SELECT count(*) n FROM orders WHERE paid_at >= $1 AND paid_at < $2 AND NOT is_synthetic`);
    case 'shopper_clicks': return q(`SELECT count(*) n FROM affiliate_clicks WHERE clicked_at >= $1 AND clicked_at < $2 AND NOT coalesce(is_bot,false) AND NOT coalesce(internal,false)`);
    case 'page_views_rfq': return q(`SELECT coalesce(sum(views),0) n FROM page_views_daily WHERE path LIKE '/rfq%' AND source <> 'internal' AND day >= $1::date AND day < $2::date`);
    case 'page_views_divisions': return q(`SELECT coalesce(sum(views),0) n FROM page_views_daily WHERE (path IN ('/business','/ai','/rfq','/developers') OR path LIKE '/rfq/%' OR path LIKE '/ai/%') AND source <> 'internal' AND day >= $1::date AND day < $2::date`);
    case 'quote_requests_sent': return q(`SELECT count(*) n FROM business_quotes WHERE sent_at >= $1 AND sent_at < $2`);
    default: return 0;
  }
}

/** A61: fills each running experiment's result from real rows; once it has ended, asks the owner to keep, kill or extend. */
export async function reviewExperiments(ctx: AgentContext): Promise<{ measured: number; awaitingDecision: number }> {
  const rows = (await ctx.db.query(`SELECT id, name, metric, starts_on::text starts_on, ends_on::text ends_on, baseline::float baseline, target::float target FROM experiments WHERE decision='running'`)).rows;
  let awaiting = 0;
  for (const e of rows) {
    const to = new Date(Math.min(ctx.now.getTime(), new Date(`${e.ends_on}T00:00:00Z`).getTime() + 86_400_000)).toISOString();
    const result = await measureMetric(ctx.db, e.metric, `${e.starts_on}T00:00:00Z`, to);
    await ctx.db.query(`UPDATE experiments SET result=$2, measured_at=now() WHERE id=$1`, [e.id, result]);
    if (new Date(`${e.ends_on}T23:59:59Z`) < ctx.now) {
      awaiting++;
      const hit = e.target != null ? result >= e.target : null;
      await ctx.ownerAction({ kind: 'other', service: 'experiments', urgency: 'normal',
        title: `Experiment ended: ${String(e.name).slice(0, 80)} (${result} ${e.metric.replace(/_/g, ' ')})`,
        reason: `Result ${result}${e.target != null ? ` vs target ${e.target}` : ''}${e.baseline != null ? `, baseline ${e.baseline}` : ''}. ${hit === true ? 'Target met: suggest keep.' : hit === false ? 'Target missed: suggest kill unless there is a reason to extend.' : 'No target set.'}`,
        recommendedResponse: 'Admin → Procurement → Experiments: Keep, Kill or Extend.', dedupeKey: `exp-${e.id}` });
    }
  }
  return { measured: rows.length, awaitingDecision: awaiting };
}

/** The owner's 10 daily items (mandate 17 Dec 2026), for the 8:30 AM email. Every number is a count of real rows. */
/**
 * Owner goal (17 Dec 2026): USD 1 billion of orders (GMV) through BuySense in a year, at about a 1% take.
 * GMV is the value of orders buyers placed through BuySense. It is NEVER revenue (CLAUDE.md): BuySense earns only its
 * commission or margin on it. Counted: paid shop orders (net of processed refunds; cancelled/refunded excluded) and RFQ
 * orders confirmed by a purchase order, invoice or written supplier confirmation (owner's GMV strategy, migration 0053; goods +
 * shipping + tax + fees, net of refunds; cancelled excluded).
 * Synthetic rows never count. Affiliate clicks/sales on other sites are not counted.
 */
export const GMV_GOAL_USD = 1_000_000_000;
export async function gmvTotals(db: pg.Pool, from: Date, to: Date): Promise<{ currency: string; shop: number; rfq: number; total: number }[]> {
  const rows = (await db.query(`
    SELECT currency_code, sum(shop)::float shop, sum(rfq)::float rfq FROM (
      SELECT o.currency_code, greatest(0, o.total - coalesce((SELECT sum(r.amount) FROM refunds r WHERE r.order_id=o.id AND r.status='processed'),0)) shop, 0 rfq
        FROM orders o WHERE o.paid_at >= $1 AND o.paid_at < $2 AND NOT o.is_synthetic AND o.status NOT IN ('cancelled','refunded')
      UNION ALL
      SELECT q.currency_code, 0, greatest(0, q.unit_price * q.quantity + q.shipping + q.tax + q.fees - q.refunded_amount)
        FROM rfq_quotes q WHERE q.status='accepted' AND q.order_confirmed_at >= $1 AND q.order_confirmed_at < $2 AND q.gmv_evidence IS NOT NULL AND q.cancelled_at IS NULL AND NOT q.is_synthetic
    ) g GROUP BY currency_code ORDER BY currency_code`, [from, to])).rows;
  return rows.map((r) => ({ currency: r.currency_code, shop: r.shop, rfq: r.rfq, total: r.shop + r.rfq }));
}
/** Owner-approved $1B GMV plan (17 Dec 2026): monthly GMV checkpoints in USD; June is a range. January: owner 23 Dec, USD 300,000. */
export const GMV_CHECKPOINTS: Record<string, { low: number; high: number }> = {
  '2027-01': { low: 300_000, high: 300_000 }, '2027-02': { low: 40_000, high: 40_000 }, '2027-03': { low: 100_000, high: 100_000 },
  '2027-04': { low: 500_000, high: 500_000 }, '2027-05': { low: 2_000_000, high: 2_000_000 }, '2027-06': { low: 5_000_000, high: 10_000_000 },
};
export function gmvCheckpointLine(month: string, mtd: Awaited<ReturnType<typeof gmvTotals>>): string {
  const usd = mtd.find((x) => x.currency === 'USD')?.total ?? 0;
  const other = mtd.filter((x) => x.currency !== 'USD').map((x) => `${x.currency} ${money(x.total)}`).join(', ');
  const cp = GMV_CHECKPOINTS[month];
  const next = Object.keys(GMV_CHECKPOINTS).sort().find((m) => m >= month);
  const target = (c: { low: number; high: number }) => c.low === c.high ? `USD ${money(c.low)}` : `USD ${money(c.low)}–${money(c.high)}`;
  return `  12. GMV vs checkpoint: ${month} so far USD ${money(usd)}${other ? ` (plus ${other}, not converted)` : ''}. ${cp
    ? `Checkpoint for ${month}: ${target(cp)} a month; ${(usd / cp.low * 100).toFixed(1)}% reached.`
    : `No checkpoint this month; the first is ${next} at ${target(GMV_CHECKPOINTS[next!]!)}.`}`;
}
const money = (n: number) => n.toLocaleString('en-US', { maximumFractionDigits: 2 });
export function gmvLine(day: Awaited<ReturnType<typeof gmvTotals>>, year: Awaited<ReturnType<typeof gmvTotals>>): string {
  const fmt = (g: typeof day) => g.length ? g.map((x) => `${x.currency} ${money(x.total)} (shop ${money(x.shop)}, RFQ ${money(x.rfq)})`).join('; ') : '0';
  const usd = year.find((x) => x.currency === 'USD')?.total ?? 0;
  return `  11. GMV, orders placed through BuySense (NOT revenue; we earn only our commission or margin on it): yesterday ${fmt(day)}; last 365 days ${fmt(year)}. Goal USD 1,000,000,000 in a year: ${(usd / GMV_GOAL_USD * 100).toFixed(6)}% so far (USD only).`;
}

export async function procurementReport(db: pg.Pool, p: { from: Date; to: Date }): Promise<{ lines: string[]; data: Record<string, unknown> }> {
  const n = async (sql: string, args: unknown[] = [p.from, p.to]) => Number((await db.query(sql, args)).rows[0]?.n ?? 0);
  const data = {
    suppliersDiscovered: await n(`SELECT count(*) n FROM partner_prospects WHERE kind NOT IN ('affiliate_network','affiliate_programme') AND created_at >= $1 AND created_at < $2`),
    programmesDiscovered: await n(`SELECT count(*) n FROM partner_prospects WHERE kind IN ('affiliate_network','affiliate_programme') AND created_at >= $1 AND created_at < $2`),
    contacted: await n(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND sent_at >= $1 AND sent_at < $2`),
    responses: await n(`SELECT count(*) n FROM outreach_log WHERE direction='in' AND created_at >= $1 AND created_at < $2`),
    approvedPartners: await n(`SELECT count(*) n FROM partner_prospects WHERE status='approved' AND updated_at >= $1 AND updated_at < $2`),
    approvedPartnersTotal: await n(`SELECT count(*) n FROM partner_prospects WHERE status='approved'`, []),
    businessCustomers: await n(`SELECT count(DISTINCT email) n FROM shopping_requests WHERE kind='business' AND confirmed_at >= $1 AND confirmed_at < $2`),
    rfqs: await n(`SELECT count(*) n FROM shopping_requests WHERE kind='business' AND confirmed_at >= $1 AND confirmed_at < $2`),
    quotesDrafted: await n(`SELECT count(*) n FROM business_quotes WHERE created_at >= $1 AND created_at < $2`),
    quotesSent: await n(`SELECT count(*) n FROM business_quotes WHERE sent_at >= $1 AND sent_at < $2`),
    quotesAwaitingOwner: await n(`SELECT count(*) n FROM business_quotes WHERE status='draft' AND valid_until > now()`, []),
    earlyAccess: await n(`SELECT count(*) n FROM division_waitlist WHERE created_at >= $1 AND created_at < $2`),
    supplierRegistrations: await n(`SELECT count(*) n FROM supplier_accounts WHERE created_at >= $1 AND created_at < $2`),
    suppliersVerified: await n(`SELECT count(*) n FROM supplier_accounts WHERE status='verified' AND decided_at >= $1 AND decided_at < $2`),
    suppliersAwaitingOwner: await n(`SELECT count(*) n FROM supplier_accounts WHERE status='pending'`, []),
    supplierQuotes: await n(`SELECT count(*) n FROM rfq_quotes WHERE created_at >= $1 AND created_at < $2`),
    proceedsAwaitingOwner: await n(`SELECT count(*) n FROM owner_actions WHERE dedupe_key LIKE 'rfq-proceed-%' AND status IN ('open','in_progress')`, []),
    buyerProceeds: await n(`SELECT count(*) n FROM rfq_quotes WHERE status='accepted' AND decided_at >= $1 AND decided_at < $2`),
  };
  const orders = (await db.query(`SELECT count(*)::int n, o.currency_code, coalesce(sum(o.total),0)::float revenue,
      coalesce(sum((SELECT sum(l.quantity * coalesce(l.unit_cost, (coalesce((f.cost_breakdown->'fixed'->>'supplierCost')::float,0) + coalesce((f.cost_breakdown->'fixed'->>'shipping')::float,0))))
                     FROM order_items l JOIN offers f ON f.id=l.offer_id WHERE l.order_id=o.id)),0)::float cost
      FROM orders o WHERE o.paid_at >= $1 AND o.paid_at < $2 AND NOT o.is_synthetic GROUP BY o.currency_code`, [p.from, p.to])).rows;
  const aiUsd = Number((await db.query(`SELECT coalesce(sum(cost_usd),0)::float n FROM agent_costs WHERE incurred_at >= $1 AND incurred_at < $2`, [p.from, p.to])).rows[0].n);
  const experiments = (await db.query(`SELECT name, metric, result::float result, target::float target, decision FROM experiments WHERE decision='running' OR decided_at >= $1 ORDER BY created_at`, [p.from])).rows;
  const blockers = (await db.query(`SELECT code FROM agent_definitions WHERE code IN ('A16','A20','A37','A40','A61') AND state='waiting_dependency'`)).rows.map((r) => r.code);
  const orderLine = orders.length ? orders.map((o) => `${o.n} paid (${o.currency_code} ${o.revenue.toFixed(2)} revenue, supplier cost ${o.cost.toFixed(2)}, contribution before fees ${(o.revenue - o.cost).toFixed(2)})`).join('; ') : '0 paid orders';
  const gmvDay = await gmvTotals(db, p.from, p.to);
  const gmvYear = await gmvTotals(db, new Date(p.to.getTime() - 365 * 86_400_000), p.to);
  const monthStart = new Date(Date.UTC(p.from.getUTCFullYear(), p.from.getUTCMonth(), 1));
  const gmvMonth = await gmvTotals(db, monthStart, p.to);
  // Buyer-email campaigns (daily tactics): shown with the experiments so they are judged the same way.
  const campaigns = await buyerCampaignStats(db).catch(() => []);
  const campaignText = campaigns.length ? ` Email campaigns: ${campaigns.map((c) => `${c.campaign} (${c.sent} sent to ${c.prospects} companies, ${c.replies} replies, ${c.stops} opt-outs${c.quickStops ? `, ${c.quickStops} of them within 2 minutes of our email, likely link scanners` : ''}, ${c.rfqs} RFQs)`).join('; ')}.` : '';
  // 21 Dec (GMV thread): contact discovery is the bottleneck, so the two pipeline numbers are reported every day.
  const crawl = (await db.query(`SELECT count(*) FILTER (WHERE checked_at >= $1 AND checked_at < $2)::int crawled, count(*) FILTER (WHERE checked_at >= $1 AND checked_at < $2 AND status='found')::int found,
      count(*) FILTER (WHERE checked_at IS NOT NULL)::int crawled_all, count(*) FILTER (WHERE status='found')::int found_all, count(*) FILTER (WHERE status='queued')::int queued FROM company_candidates`, [p.from, p.to])).rows[0];
  const buyerSent = Number((await db.query(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND buyer_prospect_id IS NOT NULL AND sent_at >= $1 AND sent_at < $2`, [p.from, p.to])).rows[0].n);
  const buyerWaiting = Number((await db.query(`SELECT count(*) n FROM buyer_prospects WHERE status='prospect' AND contact_email IS NOT NULL`)).rows[0].n);
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : 'n/a');
  // Owner 22 Dec: companies that just won public contracts (their replies show under campaign "award" in item 10).
  const aw = (await db.query(`SELECT count(*) FILTER (WHERE created_at >= $1 AND created_at < $2)::int collected, count(*) FILTER (WHERE checked_at >= $1 AND checked_at < $2)::int looked,
      count(*) FILTER (WHERE checked_at >= $1 AND checked_at < $2 AND status='prospect')::int emails, count(*) FILTER (WHERE status='new')::int waiting FROM contract_awards`, [p.from, p.to])).rows[0];
  // Owner 21 Dec 12:42 UTC: every trade and item. Show how wide the agents searched yesterday (industries and items).
  const breadth = (await db.query(`SELECT
      (SELECT count(DISTINCT lower(coalesce(sells[1], segment)))::int FROM buyer_prospects WHERE created_at >= $1 AND created_at < $2) buyer_industries,
      (SELECT count(DISTINCT lower(n))::int FROM buyer_prospects b, unnest(coalesce(b.needs, '{}')) n WHERE b.created_at >= $1 AND b.created_at < $2) buyer_items,
      (SELECT count(DISTINCT lower(c))::int FROM partner_prospects q, unnest(coalesce(q.categories, '{}')) c WHERE q.created_at >= $1 AND q.created_at < $2 AND c !~* '^NAICS') supplier_items, -- 22 Dec: registry codes are not items
      ((SELECT count(*) FROM buyer_prospects WHERE contact_email IS NOT NULL AND created_at >= $1 AND created_at < $2)
        + (SELECT count(*) FROM partner_prospects WHERE contact_email IS NOT NULL AND created_at >= $1 AND created_at < $2))::int fresh_addresses`, [p.from, p.to])).rows[0];
  const spread = await searchSpread(db, p.from, p.to);
  const need = await needLevelStats(db, p.from, p.to);
  const lines = [
    'PROCUREMENT (your 17 Dec mandate). Real rows only; 0 means none recorded.',
    `  1. New qualified prospects: ${data.suppliersDiscovered} suppliers, ${data.programmesDiscovered} affiliate programmes (prospects, not partners); supplier registrations ${data.supplierRegistrations}, verified by you ${data.suppliersVerified}.`,
    `  2. Suppliers contacted ${data.contacted}; responses ${data.responses}.`,
    `  3. Approved partnerships yesterday ${data.approvedPartners} (total approved from the pipeline ${data.approvedPartnersTotal}).`,
    `  4. New business customers (confirmed RFQ senders) ${data.businessCustomers}; early-access sign-ups ${data.earlyAccess}.`,
    `  5. Genuine RFQs ${data.rfqs}; BuySense quotes drafted ${data.quotesDrafted}, sent ${data.quotesSent}, waiting for your approval ${data.quotesAwaitingOwner}; supplier quotes ${data.supplierQuotes}; buyers who chose a supplier quote ${data.buyerProceeds}.`,
    `  6. Completed transactions: ${orderLine}.`,
    `  7. Costs yesterday: AI $${aiUsd.toFixed(2)} (ad spend is in the scorecard above).`,
    `  8. Blockers: ${blockers.length ? `${blockers.join(', ')} waiting on a dependency` : 'none on the procurement agents'}.`,
    `  9. Your approvals: ${data.quotesAwaitingOwner} quotes, ${data.suppliersAwaitingOwner} suppliers to verify, ${data.proceedsAwaitingOwner} buyer orders to confirm with suppliers; see YOUR OPEN ACTIONS below.`,
    `  10. Experiments: ${experiments.length ? experiments.map((e) => `${e.name} (${e.metric.replace(/_/g, ' ')} ${e.result ?? 0}${e.target != null ? `/${e.target}` : ''}, ${e.decision})`).join('; ') : 'none running'}.${campaignText}`,
    gmvLine(gmvDay, gmvYear),
    gmvCheckpointLine(monthStart.toISOString().slice(0, 7), gmvMonth),
    `  11. Contact pipeline: crawled ${crawl.crawled} companies yesterday, published email found for ${crawl.found} (${pct(crawl.found, crawl.crawled)}); all time ${crawl.found_all} of ${crawl.crawled_all} (${pct(crawl.found_all, crawl.crawled_all)}), ${crawl.queued} still queued. Buyers contacted yesterday ${buyerSent}; ${buyerWaiting} buyer addresses waiting${buyerWaiting < 75 ? ' (STARVED: fewer addresses than one day of the ramp)' : ''}. Contract winners: ${aw.collected} new goods/works awards collected, ${aw.looked} winners looked up, ${aw.emails} published emails found, ${aw.waiting} awards waiting.`,
    `  12. Search breadth (all trades): new buyers yesterday came from ${breadth.buyer_industries} industries and named ${breadth.buyer_items} different items; new suppliers named ${breadth.supplier_items} different items. Fresh published addresses found: ${breadth.fresh_addresses} (owner floor: at least 1,000 a day${breadth.fresh_addresses < 1000 ? ', BELOW FLOOR' : ''}).`,
    spread.line,
    need.line,
  ];
  return { lines, data: { ...data, orders, aiUsd, experiments, blockers, gmvDay, gmvYear, contactPipeline: { ...crawl, buyerSent, buyerWaiting }, searchBreadth: breadth, searchSpread: spread.data, needLevels: need.data } };
}

/**
 * Owner pricing rule (17 Dec 2026): review pricing every 30 days from actual usage, profitability and feedback.
 * A61 raises one owner action with real numbers; it never changes a price (founder approval needed for any charge).
 */
export async function pricingReview(ctx: AgentContext): Promise<{ due: boolean }> {
  const v = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='pricing_review'`)).rows[0]?.value ?? null;
  if (!pricingReviewDue(v?.lastAt ?? null, ctx.now)) return { due: false };
  const n = async (sql: string, args: unknown[] = []) => Number((await ctx.db.query(sql, args)).rows[0]?.n ?? 0);
  const live = ((await ctx.db.query(`SELECT value FROM system_settings WHERE key='pricing_live'`)).rows[0]?.value ?? []) as string[];
  const paidIds = PLANS.filter((p) => p.priceUsd > 0).map((p) => p.id);
  const lines = [
    `Paid plans live: ${Array.isArray(live) && live.length ? live.join(', ') : 'none (all paid plans still planned, nothing charged)'}`,
    `AI cost last 30 days: $${(await n(`SELECT coalesce(sum(cost_usd),0)::float n FROM agent_costs WHERE incurred_at > now() - interval '30 days'`)).toFixed(2)}`,
    `API calls last 30 days: ${await n(`SELECT coalesce(sum(calls),0)::int n FROM api_usage_daily WHERE day > current_date - 30`)} from ${await n(`SELECT count(DISTINCT key_id)::int n FROM api_usage_daily WHERE day > current_date - 30`)} keys`,
    `Waiting-list sign-ups for paid plans: ${await n(`SELECT count(*)::int n FROM division_waitlist WHERE feature = ANY($1)`, [paidIds])}`,
    `Business RFQs last 30 days: ${await n(`SELECT count(*)::int n FROM shopping_requests WHERE kind='business' AND created_at > now() - interval '30 days'`)}`,
    `Verified suppliers: ${await n(`SELECT count(*)::int n FROM supplier_accounts WHERE status='verified'`)}`,
  ];
  await ctx.ownerAction({ kind: 'other', urgency: 'normal', service: 'pricing', title: 'Monthly pricing review (every 30 days)', reason: lines.join('\n'),
    recommendedResponse: 'Keep, change or open plans (see /pricing). Any new or higher charge needs your approval; nothing changes automatically.',
    dedupeKey: `a61-pricing:${ctx.now.toISOString().slice(0, 10)}` });
  await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('pricing_review', $1) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
    [JSON.stringify({ lastAt: ctx.now.toISOString() })]);
  return { due: true };
}

/**
 * Owner 22 Dec 13:46 UTC (repeated): never a 2-3 country search, every trade. How many countries and trades were searched and
 * emailed yesterday, with a warning when one country has more than half, so a narrow search is noticed before the owner does.
 * Searched = companies the crawler checked plus new prospects; emailed = first and follow-up emails to buyers and suppliers.
 */
export async function searchSpread(db: AgentContext['db'], from: Date, to: Date) {
  const top = async (sql: string) => (await db.query(sql, [from, to])).rows as { k: string | null; n: number }[];
  const searched = await top(`SELECT k, sum(n)::int n FROM (
      SELECT coalesce(country_code, '--') k, count(*) n FROM company_candidates WHERE checked_at >= $1 AND checked_at < $2 GROUP BY 1
      UNION ALL SELECT coalesce(country_code, '--'), count(*) FROM buyer_prospects WHERE created_at >= $1 AND created_at < $2 GROUP BY 1
      UNION ALL SELECT coalesce(country_code, '--'), count(*) FROM partner_prospects WHERE created_at >= $1 AND created_at < $2 GROUP BY 1) x GROUP BY k ORDER BY n DESC`);
  const emailed = await top(`SELECT coalesce(b.country_code, p.country_code, '--') k, count(*)::int n FROM outreach_log l
      LEFT JOIN buyer_prospects b ON b.id=l.buyer_prospect_id LEFT JOIN partner_prospects p ON p.id=l.prospect_id
     WHERE l.direction='out' AND l.status='sent' AND l.sent_at >= $1 AND l.sent_at < $2 GROUP BY 1 ORDER BY 2 DESC`);
  const trades = (await db.query(`SELECT
      (SELECT count(DISTINCT lower(t))::int FROM (SELECT coalesce(industry, segment) t FROM company_candidates WHERE checked_at >= $1 AND checked_at < $2
         UNION ALL SELECT coalesce(sells[1], segment) FROM buyer_prospects WHERE created_at >= $1 AND created_at < $2
         UNION ALL SELECT categories[1] FROM partner_prospects WHERE created_at >= $1 AND created_at < $2) s WHERE t IS NOT NULL) searched,
      (SELECT count(DISTINCT lower(coalesce(b.sells[1], b.segment, p.categories[1])))::int FROM outreach_log l
         LEFT JOIN buyer_prospects b ON b.id=l.buyer_prospect_id LEFT JOIN partner_prospects p ON p.id=l.prospect_id
        WHERE l.direction='out' AND l.status='sent' AND l.sent_at >= $1 AND l.sent_at < $2) emailed`, [from, to])).rows[0] as { searched: number; emailed: number };
  const share = (rows: { k: string | null; n: number }[]) => { const total = rows.reduce((a, r) => a + Number(r.n), 0); const t = rows[0];
    return { countries: rows.filter((r) => r.k !== '--').length, total, top: t?.k ?? null, topShare: total && t ? Math.round((Number(t.n) / total) * 100) : 0 }; };
  const s = share(searched), e = share(emailed);
  const warn = [s, e].some((x) => x.total >= 20 && x.topShare > 50);
  const part = (label: string, x: ReturnType<typeof share>, nTrades: number) => `${label} ${x.countries} countries and ${nTrades} trades${x.top ? ` (top ${x.top} ${x.topShare}%)` : ''}`;
  const line = `  13. Countries and trades (owner: the whole world, every trade except hazardous ones): ${part('searched', s, trades.searched)}; ${part('emailed', e, trades.emailed)}.`
    + (warn ? ` WARNING: one country is over half of yesterday's ${s.total >= 20 && s.topShare > 50 ? 'search' : 'emails'}; the search is too narrow.` : '');
  return { line, data: { searched: s, emailed: e, trades, warning: warn } };
}

/** Owner 23 Dec 04:44-04:45 UTC: buyer leads by what proves their need (asked now, won a contract, general company), and how
 *  each half of the 50/50 split did: leads found, first emails, replies (replies counted on prospects first emailed in the window
 *  or before, any time in the window). */
export async function needLevelStats(db: AgentContext['db'], from: Date, to: Date) {
  const rows = (await db.query(`SELECT l.level,
      (SELECT count(*)::int FROM buyer_prospects b WHERE b.need_level=l.level AND b.audience='buyer' AND b.created_at >= $1 AND b.created_at < $2) found,
      (SELECT count(*)::int FROM buyer_prospects b WHERE b.need_level=l.level AND b.status='prospect' AND b.contact_email IS NOT NULL) waiting,
      (SELECT count(*)::int FROM outreach_log o JOIN buyer_prospects b ON b.id=o.buyer_prospect_id WHERE b.need_level=l.level AND o.direction='out' AND o.status='sent' AND o.step=0 AND o.sent_at >= $1 AND o.sent_at < $2) emailed,
      (SELECT count(*)::int FROM outreach_log o JOIN buyer_prospects b ON b.id=o.buyer_prospect_id WHERE b.need_level=l.level AND o.direction='in' AND o.created_at >= $1 AND o.created_at < $2) replies,
      (SELECT count(*)::int FROM outreach_log o JOIN buyer_prospects b ON b.id=o.buyer_prospect_id WHERE b.need_level=l.level AND o.direction='out' AND o.status='sent' AND o.step=0) emailed_all,
      (SELECT count(DISTINCT b.id)::int FROM outreach_log o JOIN buyer_prospects b ON b.id=o.buyer_prospect_id WHERE b.need_level=l.level AND o.direction='in') replied_all
    FROM (VALUES ('asked'), ('awarded'), ('general')) l(level)`, [from, to])).rows as { level: string; found: number; waiting: number; emailed: number; replies: number; emailed_all: number; replied_all: number }[];
  const label: Record<string, string> = { asked: 'asked now', awarded: 'won a contract', general: 'general companies' };
  const pct = (a: number, b: number) => (b ? `${Math.round((a / b) * 1000) / 10}%` : 'n/a');
  const line = `  14. Buyer leads by proof of need (owner: 50/50 split of first emails, proven vs general): ${rows.map((r) =>
    `${label[r.level]}: ${r.found} found, ${r.emailed} first emails, ${r.replies} replies yesterday (all time ${r.replied_all} of ${r.emailed_all} replied, ${pct(r.replied_all, r.emailed_all)}; ${r.waiting} waiting)`).join('; ')}.`;
  const t = (await db.query(`SELECT count(*)::int found, count(DISTINCT country_code)::int countries, count(DISTINCT lower(coalesce(trade, category)))::int trades,
      count(*) FILTER (WHERE status='prospect')::int leads, count(DISTINCT source)::int sources FROM open_tenders WHERE created_at >= $1 AND created_at < $2`, [from, to])).rows[0] ?? {};
  const tline = ` Posted requirements (open tenders, open-licence sources) yesterday: ${t.found ?? 0} found in ${t.countries ?? 0} countries and ${t.trades ?? 0} trades from ${t.sources ?? 0} sources; ${t.leads ?? 0} became "asked now" leads.`;
  return { line: line + tline, data: rows, openTenders: t };
}
