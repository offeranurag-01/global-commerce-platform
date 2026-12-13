import { listingMeta, verifyArticle, categoriseEnquiry, replyDraft } from '@gacp/core';
import type { AgentHandler } from '../context.js';

const BATCH = 1000;

// ─── A12 Product Listing (S14): SEO title/description from stored data only ───
export const productListing: AgentHandler = async (ctx) => {
  const rows = (await ctx.db.query(`
    SELECT p.id, p.title, p.description, b.name brand, c.name category,
           coalesce((SELECT json_agg(json_build_object('key', s.key, 'value', s.value, 'unit', s.unit) ORDER BY s.key) FROM product_specs s WHERE s.product_id=p.id), '[]') specs
      FROM products p LEFT JOIN brands b ON b.id=p.brand_id LEFT JOIN categories c ON c.id=p.category_id
      LEFT JOIN seo_metadata m ON m.entity_type='product' AND m.entity_id=p.id::text AND m.locale='en'
     WHERE p.status IN ('active','pending','out_of_stock') AND p.merged_into IS NULL AND (m.id IS NULL OR m.updated_at < p.updated_at)
     ORDER BY p.updated_at DESC LIMIT $1`, [BATCH])).rows;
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
    const verification = { checkedAt: ctx.now.toISOString(), agent: 'A26', ...v };
    if (a.status === 'verifying') {
      await ctx.db.query(`UPDATE articles SET status=$2, verification=$3, updated_at=now() WHERE id=$1`, [a.id, v.ok ? 'approved' : 'rejected', JSON.stringify(verification)]);
      v.ok ? out.approved++ : out.rejected++;
    } else {
      out.publishedRechecked++;
      await ctx.db.query(`UPDATE articles SET verification=$2, updated_at=now() WHERE id=$1`, [a.id, JSON.stringify(verification)]);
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
  const out = { risingSearches: rising, unmetDemand: unmet, source: 'BuySense on-site search only; no external trend data is connected' };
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
      reason: `Oldest from ${new Date(waiting.oldest).toISOString().slice(0, 10)}.${waiting.privacy ? ` ${waiting.privacy} are privacy requests with legal deadlines.` : ''} Email sending is not configured, so replies go from your own mailbox.`,
      recommendedResponse: 'Open Admin → Support, use the drafted reply where one is shown, send it, then mark the enquiry answered.' });
  }
  const out = { triaged: open.length, drafted, byCategory, openEnquiries: waiting.n };
  await ctx.setState(out);
  return out;
};
