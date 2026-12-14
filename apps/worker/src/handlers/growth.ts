/**
 * A61 Growth Agent (owner request, 14 Dec 2026): owns the sales target and pushes toward it inside the hard rules.
 * - Targets come from real data only: last week's actuals +15%, or a first milestone while there is no data yet.
 * - It acts only where code is safe and reversible: featured products and deals on the homepage, queued SEO and catalogue work.
 * - Anything that spends money, posts publicly or changes prices is a suggestion for the owner, never done here.
 * - Featuring never uses commission (S9.6): value (price drop), availability, listing quality and shopper interest only.
 */
import type { AgentHandler } from '../context.js';

const GROWTH = 0.15; // weekly growth target over last week's actual
const MILESTONES: Record<string, number> = { sessions: 100, product_views: 50, outbound_clicks: 10, paid_orders: 1, live_products: 50 };

export const growth: AgentHandler = async (ctx) => {
  const db = ctx.db;
  const q = async (sql: string, args: unknown[] = []) => Number((await db.query(sql, args)).rows[0]?.n ?? 0);
  const measure = async (from: string, to: string) => ({
    sessions: await q(`SELECT count(DISTINCT session_id) n FROM analytics_events WHERE occurred_at >= $1 AND occurred_at < $2`, [from, to]),
    product_views: await q(`SELECT count(*) n FROM analytics_events WHERE event='page_view' AND path LIKE '/p/%' AND occurred_at >= $1 AND occurred_at < $2`, [from, to]),
    outbound_clicks: await q(`SELECT count(*) n FROM affiliate_clicks WHERE clicked_at >= $1 AND clicked_at < $2`, [from, to]),
    paid_orders: await q(`SELECT count(*) n FROM orders WHERE paid_at >= $1 AND paid_at < $2 AND NOT is_synthetic`, [from, to]),
  });
  const week = new Date(Date.UTC(ctx.now.getUTCFullYear(), ctx.now.getUTCMonth(), ctx.now.getUTCDate() - ((ctx.now.getUTCDay() + 6) % 7)));
  const weekIso = week.toISOString().slice(0, 10);
  const prev = new Date(week.getTime() - 7 * 86400_000).toISOString();
  const next = new Date(week.getTime() + 7 * 86400_000).toISOString();
  const last = await measure(prev, week.toISOString());
  const now = await measure(week.toISOString(), next);
  const liveProducts = await q(`SELECT count(DISTINCT p.id) n FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active' WHERE p.status='active' AND NOT p.is_synthetic`);
  const lastLive = Number((await db.query(`SELECT actual FROM growth_targets WHERE period_start=$1 AND metric='live_products'`, [prev.slice(0, 10)])).rows[0]?.actual ?? 0);

  // 1. Targets for this week (set once at the first run of the week; actuals refreshed every run)
  const targets: Record<string, { baseline: number; target: number; actual: number; basis: string }> = {};
  for (const [metric, actual] of Object.entries({ ...now, live_products: liveProducts })) {
    const baseline = metric === 'live_products' ? lastLive : (last as Record<string, number>)[metric]!;
    const fromData = Math.ceil(baseline * (1 + GROWTH));
    const target = Math.max(fromData, MILESTONES[metric] ?? 1);
    const basis = baseline > 0 && fromData >= (MILESTONES[metric] ?? 1) ? `last week ${baseline} + ${GROWTH * 100}%` : `first milestone (last week ${baseline})`;
    const row = (await db.query(`INSERT INTO growth_targets (period_start, metric, baseline, target, actual, basis) VALUES ($1,$2,$3,$4,$5,$6)
        ON CONFLICT (period_start, metric) DO UPDATE SET actual=EXCLUDED.actual, updated_at=now() RETURNING baseline::float, target::float, actual::float, basis`,
      [weekIso, metric, baseline, target, actual, basis])).rows[0];
    targets[metric] = row;
  }

  // 2. Deals: drop from the highest price we observed in 30 days (real price history only)
  await db.query(`UPDATE products p SET deal_pct = d.pct FROM (
      SELECT o.product_id, max(round(100 * (h.max_price - o.price) / h.max_price, 2)) pct
        FROM offers o JOIN LATERAL (SELECT max(price) max_price FROM price_history ph WHERE ph.offer_id=o.id AND ph.observed_at > now() - interval '30 days') h ON true
       WHERE o.status='active' AND o.price > 0 AND h.max_price > o.price GROUP BY o.product_id) d
     WHERE p.id=d.product_id AND p.deal_pct IS DISTINCT FROM d.pct`).catch(async (e) => ctx.log('warn', 'deal calc failed', { error: (e as Error).message }));
  await db.query(`UPDATE products SET deal_pct=NULL WHERE deal_pct IS NOT NULL AND NOT EXISTS (
      SELECT 1 FROM offers o JOIN price_history ph ON ph.offer_id=o.id WHERE o.product_id=products.id AND o.status='active' AND ph.observed_at > now() - interval '30 days' AND ph.price > o.price)`);

  // 3. Featured products for the homepage: value, availability, listing quality, shopper interest; max 4 per category
  const cands = (await db.query(`SELECT p.id, p.category_id, coalesce(p.deal_pct,0)::float deal,
        (length(coalesce(p.description,'')) >= 200)::int + (EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id))::int AS quality,
        (SELECT count(*) FROM analytics_events e WHERE e.event='page_view' AND e.path = '/p/' || p.slug AND e.occurred_at > now() - interval '14 days')::int views,
        (SELECT count(*) FROM affiliate_clicks c JOIN offers o ON o.id=c.offer_id WHERE o.product_id=p.id AND c.clicked_at > now() - interval '14 days')::int clicks,
        extract(epoch FROM now() - coalesce(p.published_at, p.created_at)) / 86400 AS age_days
      FROM products p WHERE p.status='active' AND p.merged_into IS NULL AND NOT p.is_synthetic
        AND EXISTS (SELECT 1 FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.availability='in_stock')`)).rows;
  const scored = cands.map((c) => ({ ...c, s: 0.4 * Math.min(1, c.deal / 30) + 0.25 * (c.views >= 20 ? Math.min(1, c.clicks / c.views / 0.1) : 0)
    + 0.2 * (c.quality / 2) + 0.15 * Math.max(0, 1 - Number(c.age_days) / 30) })).sort((a, b) => b.s - a.s);
  const perCat = new Map<string, number>(); const featured: string[] = [];
  for (const c of scored) {
    const k = c.category_id ?? 'none';
    if ((perCat.get(k) ?? 0) >= 4) continue;
    perCat.set(k, (perCat.get(k) ?? 0) + 1); featured.push(c.id);
    if (featured.length >= 24) break;
  }
  const before = (await db.query(`SELECT id FROM products WHERE featured_rank IS NOT NULL ORDER BY featured_rank`)).rows.map((r) => r.id).join(',');
  await db.query(`UPDATE products SET featured_rank=NULL WHERE featured_rank IS NOT NULL AND NOT (id = ANY($1::uuid[]))`, [featured]);
  for (let i = 0; i < featured.length; i++) await db.query(`UPDATE products SET featured_rank=$2 WHERE id=$1`, [featured[i], i + 1]);
  const featuredChanged = before !== featured.join(',');

  // 4. Weak listings and catalogue gaps
  const weak = (await db.query(`SELECT p.title, p.slug,
        array_remove(ARRAY[CASE WHEN length(coalesce(p.description,'')) < 80 THEN 'short description' END,
          CASE WHEN NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id) THEN 'no image' END,
          CASE WHEN p.category_id IS NULL THEN 'no category' END], NULL) problems
      FROM products p WHERE p.status='active' AND NOT p.is_synthetic
        AND (length(coalesce(p.description,'')) < 80 OR p.category_id IS NULL OR NOT EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id))
      LIMIT 200`)).rows;
  const stuck = Object.fromEntries((await db.query(`SELECT status, count(*)::int n FROM products WHERE NOT is_synthetic AND status IN ('research','needs_review') GROUP BY 1`)).rows.map((r) => [r.status, r.n]));
  const unpriced = await q(`SELECT count(*) n FROM offers WHERE model IN ('dropship','print_on_demand') AND price = 0 AND cost_breakdown IS NOT NULL`);
  const noDelivery = await q(`SELECT count(*) n FROM offers WHERE model IN ('dropship','print_on_demand') AND cost_breakdown IS NULL`);

  // 5. Queue work other agents do (safe, internal)
  const stamp = ctx.now.toISOString().slice(0, 13);
  const queued: string[] = [];
  if (featuredChanged) { await ctx.enqueueTask('A27', 'run_now', {}, `a27-growth-${stamp}`); await ctx.enqueueTask('A23', 'run_now', {}, `a23-growth-${stamp}`); queued.push('A27 internal links', 'A23 technical SEO'); }
  if ((stuck.needs_review ?? 0) > 0) { await ctx.enqueueTask('A10', 'run_now', {}, `a10-growth-${stamp}`); queued.push('A10 categorise'); }
  if (unpriced > 0) { await ctx.enqueueTask('A15', 'run_now', {}, `a15-growth-${stamp}`); queued.push('A15 price'); }

  // 6. Daily suggestions for the owner (data-backed; the owner decides)
  const states = Object.fromEntries((await db.query(`SELECT code, persistent_state s FROM agent_definitions WHERE code IN ('A07','A22','A29')`)).rows.map((r) => [r.code, r.s ?? {}]));
  const deals = (await db.query(`SELECT p.title, p.slug, p.deal_pct::float pct FROM products p WHERE p.featured_rank IS NOT NULL AND p.deal_pct >= 10 ORDER BY p.deal_pct DESC LIMIT 3`)).rows;
  const top = (await db.query(`SELECT title, slug FROM products WHERE featured_rank IS NOT NULL ORDER BY featured_rank LIMIT 3`)).rows;
  const site = ctx.env.SITE_URL ?? 'https://buysense.online';
  const suggestions: string[] = [];
  const behind = Object.entries(targets).filter(([, t]) => t.actual < t.target);
  if (liveProducts < (MILESTONES.live_products ?? 50)) suggestions.push(`Only ${liveProducts} products are live (target ${targets.live_products?.target}). ${stuck.research ?? 0} wait in research and ${stuck.needs_review ?? 0} in review. Join more programmes (Admitad, Awin) and add supplier products; I keep importing and publishing.`);
  if (unpriced || noDelivery) suggestions.push(`${unpriced} supplier offers wait for a price and ${noDelivery} have no delivery cost (cannot be sold). Pricing is queued; products without a delivery cost need a different shipping method at the supplier.`);
  if (deals.length) suggestions.push(`Share today's best real deals (needs your OK to post): ${deals.map((d) => `${d.title} −${d.pct}% ${site}/p/${d.slug}`).join(' · ')}`);
  else if (top.length) suggestions.push(`Share today's featured products (needs your OK to post): ${top.map((d) => `${d.title} ${site}/p/${d.slug}`).join(' · ')}`);
  const unmet = (states.A07?.unmetDemand ?? []) as { query: string; n: number }[];
  if (unmet.length) suggestions.push(`Shoppers searched with no results: ${unmet.slice(0, 5).map((u) => `"${u.query}"`).join(', ')}. Add products for these.`);
  const cand = (states.A22?.higherRateCandidates ?? []) as { name: string }[];
  if (cand.length) suggestions.push(`Programmes worth joining (higher published rates): ${cand.slice(0, 3).map((c) => c.name).join(', ')}.`);
  if (weak.length) suggestions.push(`${weak.length} live listings are weak (${weak.slice(0, 3).map((w) => `${w.title}: ${w.problems.join(', ')}`).join('; ')}). Better feeds or supplier data fix this.`);
  if (now.sessions < (targets.sessions?.target ?? 0)) suggestions.push(`Traffic ${now.sessions}/${targets.sessions?.target} this week: submit the sitemap in Google Search Console and Bing, and share the buying guides. Paid ads stay off (budget 0).`);
  if (now.paid_orders < (targets.paid_orders?.target ?? 0) && liveProducts > 0) suggestions.push('No direct order yet this week: check one product end to end on a phone (page → Buy now → PayPal) and fix anything confusing.');

  const out = { week: weekIso, targets, behind: behind.map(([m]) => m), featured: featured.length, featuredChanged, deals: deals.length, weakListings: weak.length, queued, suggestions };
  await ctx.setState({ ...out, at: ctx.now.toISOString() });
  if (suggestions.length)
    await ctx.ownerAction({ kind: 'other', urgency: 'normal', service: 'growth', title: `Growth: today's ${suggestions.length} suggested actions`,
      reason: suggestions.map((s, i) => `${i + 1}. ${s}`).join('\n').slice(0, 1900), recommendedResponse: 'Admin → Growth shows targets and progress. Approve any posting yourself.',
      dedupeKey: `a61-daily:${ctx.now.toISOString().slice(0, 10)}` });
  return out;
};
