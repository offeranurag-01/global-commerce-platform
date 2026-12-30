import { listingMeta, verifyArticle, categoriseEnquiry, replyDraft, RAW_META_PATTERN } from '@gacp/core';
import { smtpConfig } from '@gacp/db';
import { computeSignals, saveSignals } from './signals.js';
import { demandTopics } from './demand-topics.js';
import type { AgentHandler } from '../context.js';

const BATCH = 1000;

// ─── A12 Product Listing (S14): SEO title/description from stored data only ───
export const productListing: AgentHandler = async (ctx) => {
  const rows = (await ctx.db.query(`
    SELECT p.id, p.title, p.description, b.name brand, c.name category,
           coalesce((SELECT json_agg(json_build_object('key', s.key, 'value', s.value, 'unit', s.unit) ORDER BY s.key) FROM product_specs s WHERE s.product_id=p.id), '[]') specs
      FROM products p LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories c ON c.id=p.category_id
      LEFT JOIN seo_metadata m ON m.entity_type='product' AND m.entity_id=p.id::text AND m.locale='en'
     WHERE p.status IN ('active','pending','out_of_stock') AND p.merged_into IS NULL AND (m.id IS NULL OR m.updated_at < p.updated_at OR m.description ~ $2)
     ORDER BY p.updated_at DESC LIMIT $1`, [BATCH, RAW_META_PATTERN])).rows;
  const missing: Record<string, number> = {};
  for (const p of rows) {
    const m = listingMeta({ title: p.title, brand: p.brand, category: p.category, description: p.description, specs: p.specs }, ctx.env.BRAND_NAME ?? 'BuySense');
    for (const k of m.missing) missing[k] = (missing[k] ?? 0) + 1;
    await ctx.db.query(`INSERT INTO seo_metadata (entity_type, entity_id, locale, title, description) VALUES ('product',$1,'en',$2,$3)
      ON CONFLICT (entity_type, entity_id, locale) DO UPDATE SET title=EXCLUDED.title, description=EXCLUDED.description, updated_at=now()`, [p.id, m.title, m.description]);
  }
  const out = { listingsWritten: rows.length, incompleteListings: missing };
  await ctx.setState(out);
  return out;
};

// ─── A26 Content Verification (S16, S26): gate between draft and publish ───
export const contentVerification: AgentHandler = async (ctx) => {
  const live = new Set<string>((await ctx.db.query(`SELECT id FROM products WHERE status='active'`)).rows.map((r) => r.id));
  const articles = (await ctx.db.query(`SELECT a.id, a.title, a.body_md, a.product_ids, a.status,
      EXISTS (SELECT 1 FROM offers o WHERE o.product_id = ANY(a.product_ids) AND o.model IN ('affiliate','software_affiliate','lead_gen')) has_aff
     FROM articles a WHERE a.status='verifying' OR (a.status='published' AND a.updated_at < now() - interval '7 days') LIMIT 200`)).rows;
  const out = { approved: 0, rejected: 0, publishedRechecked: 0, publishedWithIssues: 0 };
  for (const a of articles) {
    const v = verifyArticle({ title: a.title, body: a.body_md, productIds: a.product_ids, liveProductIds: live, hasAffiliateOffers: a.has_aff });
    // Merged into what is stored, never replacing it: A25 keeps the guide's category there and must not write it twice.
    const verification = { checkedAt: ctx.now.toISOString(), agent: 'A26', ...v };
    if (a.status === 'verifying') {
      await ctx.db.query(`UPDATE articles SET status=$2, verification=coalesce(verification,'{}'::jsonb) || $3::jsonb, updated_at=now() WHERE id=$1`, [a.id, v.ok ? 'approved' : 'rejected', JSON.stringify(verification)]);
      v.ok ? out.approved++ : out.rejected++;
    } else {
      out.publishedRechecked++;
      await ctx.db.query(`UPDATE articles SET verification=coalesce(verification,'{}'::jsonb) || $2::jsonb, updated_at=now() WHERE id=$1`, [a.id, JSON.stringify(verification)]);
      if (!v.ok) { out.publishedWithIssues++; await ctx.log('warn', 'published article now fails verification', { article: a.id, issues: v.issues }); }
    }
  }
  await ctx.setState(out);
  return out;
};

// ─── A07 Trend Research (S8): rising demand from our own searches ───
export const trendResearch: AgentHandler = async (ctx) => {
  const rising = (await ctx.db.query(`
    WITH w AS (SELECT lower(trim(query)) q, count(*) FILTER (WHERE searched_at > now() - interval '7 days') this_week,
                      count(*) FILTER (WHERE searched_at <= now() - interval '7 days') prev_week
                 FROM search_history WHERE searched_at > now() - interval '14 days' GROUP BY 1)
    SELECT q query, this_week::int, prev_week::int, round((this_week + 1.0) / (prev_week + 1.0), 2)::float growth
      FROM w WHERE this_week >= 3 AND this_week > prev_week ORDER BY growth DESC, this_week DESC LIMIT 25`)).rows;
  const unmet = (await ctx.db.query(`SELECT lower(trim(query)) query, count(*)::int n FROM search_history
      WHERE searched_at > now() - interval '14 days' AND results = 0 GROUP BY 1 HAVING count(*) >= 3 ORDER BY 2 DESC LIMIT 25`)).rows;
  // Shared signals for the whole team (owner, 15 Dec): what is working for US shoppers, handed to the agents that act on it.
  const market = (ctx.env.DEFAULT_MARKET ?? 'US').toUpperCase();
  const signals = await computeSignals(ctx.db, market, ctx.now);
  await saveSignals(ctx.db, signals);
  const d = ctx.now.toISOString().slice(0, 13);
  for (const code of ['A06', 'A61', 'A30', 'A25']) await ctx.enqueueTask(code, 'run_now', { reason: 'new team signals from A07' }, `a07-${code}-${d}`);
  const gaps = [...new Set([...signals.gaps.map((g) => g.keyword), ...unmet.map((u) => u.query)])].slice(0, 8);
  if (gaps.length) await ctx.ownerAction({ kind: 'other', service: 'catalogue', urgency: 'normal', title: `Shoppers want products we don't have yet: ${gaps.slice(0, 3).join(', ')}`,
    reason: `Searches on BuySense with no results in the last 7 days: ${gaps.join(', ')}. CJdropshipping imports only items in My Favorites, and the other networks add products through their feeds.`,
    recommendedResponse: 'Favourite matching US-warehouse items on cjdropshipping.com (or ask Claude to do it in your Chrome), or join an Awin/Admitad programme that sells them.', dedupeKey: `a07-gaps:${ctx.now.toISOString().slice(0, 10)}` });
  const out = { risingSearches: rising, unmetDemand: unmet, hotCategories: signals.hotCategories, hotKeywords: signals.hotKeywords, handedTo: ['A06', 'A61', 'A30', 'A25'],
    source: 'Real BuySense data: clicks, page views, site search, feed price drops and Search Console. No paid trend service is connected.' };
  await ctx.setState(out);
  return out;
};

// ─── A41 Customer Support (S19): triage + policy-based drafts; humans send replies ───
export const customerSupport: AgentHandler = async (ctx) => {
  const open = (await ctx.db.query(`SELECT e.id, e.subject, e.body, e.email,
      EXISTS (SELECT 1 FROM affiliate_clicks k JOIN offers o ON o.id=k.offer_id WHERE k.clicked_at > e.created_at - interval '90 days') AND NOT EXISTS (SELECT 1 FROM orders WHERE email=e.email) partner_only
     FROM customer_enquiries e WHERE e.status='open' AND e.triaged_at IS NULL ORDER BY e.created_at LIMIT 200`)).rows;
  const byCategory: Record<string, number> = {}; let drafted = 0;
  for (const e of open) {
    const cat = categoriseEnquiry(`${e.subject ?? ''} ${e.body}`);
    byCategory[cat] = (byCategory[cat] ?? 0) + 1;
    const draft = replyDraft(cat, { boughtFromPartner: e.partner_only, contactEmail: ctx.env.SUPPORT_EMAIL ?? 'our support address' });
    if (draft) drafted++;
    await ctx.db.query(`UPDATE customer_enquiries SET category=$2, reply_draft=$3, triaged_at=now() WHERE id=$1`, [e.id, cat, draft]);
  }
  const waiting = (await ctx.db.query(`SELECT count(*)::int n, min(created_at) oldest, count(*) FILTER (WHERE category='privacy')::int privacy FROM customer_enquiries WHERE status='open'`)).rows[0];
  if (waiting.n > 0) {
    await ctx.ownerAction({ kind: waiting.privacy ? 'legal' : 'other', urgency: waiting.privacy ? 'urgent' : 'normal', service: 'Customer support',
      title: `${waiting.n} customer enquiries waiting for a reply`, dedupeKey: `a41-waiting-${ctx.now.toISOString().slice(0, 10)}`,
      reason: `Oldest from ${new Date(waiting.oldest).toISOString().slice(0, 10)}.${waiting.privacy ? ` ${waiting.privacy} are privacy requests with legal deadlines.` : ''} ${smtpConfig(ctx.env) ? 'Reply from Admin → Support; replies go from the business mailbox.' : 'Email sending is not configured, so replies go from your own mailbox.'}`,
      recommendedResponse: 'Open Admin → Support, check the drafted reply where one is shown, and send it.' });
  }
  const out = { triaged: open.length, drafted, byCategory, openEnquiries: waiting.n };
  await ctx.setState(out);
  return out;
};

// ─── A46 Customer Feedback (S19): recurring issues from genuine enquiries and returns ───
export const customerFeedback: AgentHandler = async (ctx) => {
  const byCategory = (await ctx.db.query(`SELECT coalesce(category,'untriaged') category,
      count(*) FILTER (WHERE created_at > now() - interval '30 days')::int last30, count(*) FILTER (WHERE created_at > now() - interval '60 days' AND created_at <= now() - interval '30 days')::int prev30
     FROM customer_enquiries WHERE created_at > now() - interval '60 days' GROUP BY 1 ORDER BY 2 DESC`)).rows;
  const returnReasons = (await ctx.db.query(`SELECT lower(coalesce(reason,'not given')) reason, count(*)::int n FROM returns WHERE created_at > now() - interval '90 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 10`)).rows;
  const slowReplies = Number((await ctx.db.query(`SELECT count(*) n FROM customer_enquiries WHERE status='open' AND created_at < now() - interval '48 hours'`)).rows[0].n);
  const rising = byCategory.filter((c) => c.last30 >= 5 && c.last30 >= 2 * Math.max(1, c.prev30)).map((c) => c.category);
  if (rising.length) await ctx.log('warn', 'enquiry categories rising sharply', { rising });
  const out = { enquiriesByCategory: byCategory, returnReasons90d: returnReasons, openOver48h: slowReplies, risingIssues: rising };
  await ctx.setState(out);
  return out;
};

// ─── A29 International SEO (S14, S16): market coverage, no fake localisation ───
export const internationalSeo: AgentHandler = async (ctx) => {
  const markets = (await ctx.db.query(`SELECT c.code, c.name, c.currency_code, c.languages,
      count(DISTINCT o.product_id) FILTER (WHERE o.status='active')::int products_with_local_offers
     FROM countries c LEFT JOIN offers o ON o.country_code=c.code WHERE c.is_active GROUP BY 1,2,3,4 ORDER BY 5 DESC, 1`)).rows;
  const visitors = new Map<string, number>((await ctx.db.query(`SELECT country_code, count(DISTINCT session_id)::int n FROM analytics_events WHERE occurred_at > now() - interval '28 days' AND country_code IS NOT NULL GROUP BY 1`)).rows.map((r) => [r.country_code, r.n]));
  const demandWithoutOffers = markets.filter((m) => (visitors.get(m.code) ?? 0) >= 20 && m.products_with_local_offers === 0).map((m) => ({ country: m.code, sessions28d: visitors.get(m.code) }));
  const out = {
    marketsWithOffers: markets.filter((m) => m.products_with_local_offers > 0).map((m) => ({ country: m.code, products: m.products_with_local_offers, currency: m.currency_code })),
    marketsWithoutOffers: markets.filter((m) => m.products_with_local_offers === 0).length,
    demandWithoutOffers,
    hreflang: 'Pages are served in English at one URL per product with prices chosen by the visitor’s market; no translated pages exist yet, so no hreflang alternates are published (publishing them without translations would mislead search engines).',
  };
  await ctx.setState(out);
  return out;
};

// ─── A05 CMO (S24): weekly marketing priorities from what the other agents measured ───
export const cmo: AgentHandler = async (ctx) => {
  const states = Object.fromEntries((await ctx.db.query(`SELECT code, persistent_state s FROM agent_definitions WHERE code IN ('A07','A29','A50','A51','A22')`)).rows.map((r) => [r.code, r.s]));
  const priorities: string[] = [];
  // 24 Dec (agents as one team): business demand first, from the shared demand topics A20 and A37 search.
  const topics = await demandTopics(ctx.db, 6, 'business');
  if (topics.length) priorities.push(`Business demand the buyer and supplier search works from: ${topics.join(', ')}. Business posts and guides should answer these, linking to /rfq/new.`);
  const rfq = states.A51?.rfqForm28d as { views?: number; starts?: number; posted?: number } | undefined;
  if (rfq) priorities.push(`Quote form, 28 days: ${rfq.views ?? 0} views, ${rfq.starts ?? 0} started, ${rfq.posted ?? 0} posted.`);
  const unmet = (states.A07?.unmetDemand ?? []) as { query: string; n: number }[];
  if (unmet.length) priorities.push(`Source products for searches with no results: ${unmet.slice(0, 5).map((u) => `"${u.query}" (${u.n})`).join(', ')}.`);
  const demand = (states.A29?.demandWithoutOffers ?? []) as { country: string }[];
  if (demand.length) priorities.push(`Visitors arrive from ${demand.map((d) => d.country).join(', ')} but no local offers exist: apply to programmes covering these markets.`);
  const cand = (states.A22?.higherRateCandidates ?? []) as { name: string; cat: string }[];
  if (cand.length) priorities.push(`Verify and consider applying to ${cand.slice(0, 3).map((c) => `${c.name} (${c.cat})`).join(', ')}: published rates beat our current best.`);
  const sessions = Number(states.A51?.sessions28d ?? 0);
  if (sessions < 2000) priorities.push(`Traffic is ${sessions} sessions in 28 days: focus on organic content (buying guides, comparisons) and free tools before any experiments. Paid advertising budget stays 0 until you set one.`);
  if (!priorities.length) priorities.push('No data-backed priority this week; keep publishing verified content and adding authorised feeds.');
  const out = { week: ctx.now.toISOString().slice(0, 10), priorities, basedOn: Object.keys(states) };
  await ctx.setState(out);
  return out;
};
