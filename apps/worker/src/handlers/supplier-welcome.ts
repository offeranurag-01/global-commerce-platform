import { notTestRequestSql, notHeldEmailSql, requestLine, hideContacts, countryName, DETAILS_LATER } from '@gacp/core';
/**
 * Owner 23 Dec 2026: "we can find buyers or sellers within 24-48 hours". Every new supplier (registered in the last 7 days)
 * gets one email, in the first A40 run after registering (hourly), with:
 * - open, confirmed business requests for quotation that match what it sells (product, quantity, delivery country only: never
 *   the buyer's name, email, company or budget; quoting needs verification, as before);
 * - how many likely buyers we collected and in which countries (owner 31 Dec: never their name, website or email; companies
 *   that opted out or were judged unsuitable are not counted);
 * - or, honestly, that nothing matches yet and that we keep looking.
 * Deterministic (no AI). Sent once per supplier (welcome_matches_at).
 */
import type { AgentContext } from '../context.js';
import { sendMail, smtpConfig } from '@gacp/db';
import { rfqMatches } from './rfq-alerts.js';
import { productWords } from './reply-supplier-search.js';

type Sup = { id: string; company: string; email: string; status: string; categories: string[]; ships_to: string[]; description: string | null; catalogue: string[] };

/** Words that describe what the supplier sells: categories, catalogue titles and its own description (rules, no AI). */
// 23 Dec (owner's own companies got "first buyer matches" that were not buyers): words too broad to say a company buys
// what a supplier sells. "app" matched apparel, "system" matched IT hardware buyers, "design" matched web design agencies.
const WEAK = new Set(['app', 'apps', 'system', 'systems', 'design', 'designs', 'development', 'report', 'reports', 'user', 'users', 'quality',
  'online', 'platform', 'business', 'service', 'services', 'solution', 'solutions', 'work', 'works', 'shop', 'shops', 'new', 'all', 'our', 'your',
  'make', 'makes', 'day', 'one', 'from', 'work', 'people', 'legal', 'name', 'fix', 'fixes', 'speed', 'search', 'visibility', 'automation', 'workflow']);
export function supplierWords(s: Pick<Sup, 'categories' | 'catalogue' | 'description'>): string[] {
  // Categories and catalogue only: a free-text description adds words like "legal name" and the city.
  return productWords('', [...s.categories, ...s.catalogue.slice(0, 50)].join(' ')).filter((w) => w.length >= 4 && !WEAK.has(w)).slice(0, 12);
}

export async function likelyBuyers(db: AgentContext['db'], words: string[], limit = 8): Promise<{ name: string; country: string | null; website: string }[]> {
  if (!words.length) return [];
  const tsq = words.map((w) => w.replace(/[^a-z\u00c0-\u024f]/g, '')).filter(Boolean).join(' | ');
  if (!tsq) return [];
  const a = (await db.query(`SELECT name, country_code, website FROM buyer_prospects
      WHERE status IN ('prospect','contacted','replied','signed_up') AND audience='buyer' AND discovered_by <> 'hand-found'
        AND to_tsvector('simple', segment || ' ' || array_to_string(needs, ' ')) @@ to_tsquery('simple', $1)
        AND NOT EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email = lower(buyer_prospects.contact_email)) AND ${notHeldEmailSql('buyer_prospects.contact_email')}
      ORDER BY ts_rank_cd(to_tsvector('simple', segment || ' ' || array_to_string(needs, ' ')), to_tsquery('simple', $1)) DESC, created_at DESC LIMIT $2`, [tsq, limit])).rows;
  const out = a.map((x) => ({ name: String(x.name), country: x.country_code ?? null, website: String(x.website) }));
  if (out.length < limit) {
    const b = (await db.query(`SELECT name, country_code, website FROM company_candidates
        WHERE role='buyer' AND status <> 'skipped' AND to_tsvector('simple', coalesce(industry,'') || ' ' || coalesce(segment,'')) @@ to_tsquery('simple', $1)
          AND host NOT IN (SELECT host FROM buyer_prospects WHERE host IS NOT NULL)
        ORDER BY created_at DESC LIMIT $2`, [tsq, limit - out.length])).rows;
    out.push(...b.map((x) => ({ name: String(x.name), country: x.country_code ?? null, website: String(x.website) })));
  }
  return out;
}

export async function supplierWelcomeMatches(ctx: AgentContext): Promise<{ suppliers: number; emailed: number; withMatches: number }> {
  const out = { suppliers: 0, emailed: 0, withMatches: 0 };
  if (!smtpConfig(ctx.env)) return out;
  const sups = (await ctx.db.query(`SELECT s.id, s.company, s.status, s.categories, s.ships_to, s.description, u.email,
        coalesce((SELECT array_agg(c.title) FROM (SELECT title FROM supplier_catalog_items WHERE supplier_id=s.id ORDER BY updated_at DESC LIMIT 100) c), '{}') catalogue
      FROM supplier_accounts s JOIN users u ON u.id=s.user_id
     WHERE s.welcome_matches_at IS NULL AND s.status IN ('pending','verified') AND s.created_at > now() - interval '7 days'
     ORDER BY s.created_at LIMIT 20`)).rows as Sup[];
  if (!sups.length) return out;
  const rfqs = (await ctx.db.query(`SELECT terms, request_text, company, country_code, quantity FROM shopping_requests
      WHERE kind='business' AND active AND confirmed_at IS NOT NULL AND expires_at > now() AND ${notTestRequestSql()} ORDER BY confirmed_at DESC LIMIT 200`)).rows;
  const site = (ctx.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, ''); const brand = ctx.env.BRAND_NAME ?? 'BuySense';
  for (const s of sups) {
    out.suppliers++;
    const fit = rfqs.filter((r) => (s.categories.length || s.catalogue.length) && rfqMatches(r, { ships_to: s.ships_to ?? [], categories: s.categories ?? [], catalogue: s.catalogue ?? [] })).slice(0, 10);
    const buyers = await likelyBuyers(ctx.db, supplierWords(s));
    const verified = s.status === 'verified';
    const parts = [`Hello ${s.company} team,`, '', `Thank you for registering on ${brand}. We searched straight away for buyers of what you sell.`, ''];
    if (fit.length) parts.push(`**Open requests for quotation that match what you sell (${fit.length}):**`,
      ...fit.map((r, i) => `${i + 1}. ${requestLine(hideContacts(String(r.request_text), r.company), r.quantity)}${r.country_code ? `, deliver to ${r.country_code}` : ''}`),
      verified ? `Send a quote at ${site}/supplier.` : 'You can quote on them in the supplier portal as soon as we have verified your company.', '');
    if (!fit.length) parts.push('**There are no open buyer requests for what you sell right now.** We email you as soon as one comes in.', '');
    // Owner 31 Dec 2026, 1:23 PM IST: no buyer details to a supplier before the order is final, so only how many and where.
    const places = [...new Set(buyers.map((b) => (b.country ? countryName(b.country) : null)).filter(Boolean))].join(', ');
    if (buyers.length) parts.push(`**We know ${buyers.length} ${buyers.length === 1 ? 'company' : 'companies'} that may need what you sell**${places ? ` (${places})` : ''}. We found ${buyers.length === 1 ? 'it' : 'them'} in public sources by industry; ${buyers.length === 1 ? 'it has' : 'they have'} not asked for it yet. Private deals go through BuySense. ${DETAILS_LATER}`, '');
    if (!fit.length && !buyers.length) parts.push('**Nothing matching yet.** We keep looking: each new buyer request that matches what you sell is emailed to you (at most once a day) once your company is verified.', '');
    if (!s.categories.length && !s.catalogue.length) parts.push(`Tip: add your product categories or upload your catalogue at ${site}/supplier so we can match you better.`, '');
    parts.push(`Your free business page is included: manage it at ${site}/supplier (it goes live once your company is verified).`, '', brand);
    const sent = await sendMail(ctx.db, ctx.env, { kind: 'supplier_notice', to: s.email, relatedId: s.id,
      subject: fit.length ? `${brand}: open buyer requests for ${s.company}` : buyers.length ? `${brand}: companies that may need what ${s.company} sells` : `${brand}: we're looking for buyers for ${s.company}`, text: parts.join('\n') });
    if (sent.status === 'sent') { out.emailed++; if (fit.length || buyers.length) out.withMatches++; await ctx.db.query(`UPDATE supplier_accounts SET welcome_matches_at=now() WHERE id=$1`, [s.id]); }
  }
  return out;
}
