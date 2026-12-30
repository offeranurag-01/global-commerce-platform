/**
 * Deterministic content helpers (S14, S16, S19): listings, verification and support triage.
 * Nothing here invents facts: text is assembled only from stored product data and policy text.
 */

import { cleanDescription, dropResellerNotes, hasUnprovenClaim, stripHtml } from './listing-text.js';

export interface ListingInput { title: string; brand: string | null; category: string | null; description: string | null; specs: { key: string; value: string; unit: string | null }[] }

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

const META_LABEL = /^(overview|introductions?|features?|product (information|description)|description|specifications?|fabric|style)\b\s*:?\s*/i;
/** A sentence fit for a search result: long enough, not a size table, not a buying or care note. */
function saysWhatItIs(s: string): boolean {
  return s.length >= 40 && /^[A-Z]/.test(s) && (s.match(/\d/g) ?? []).length / s.length < 0.12 && (s.match(/,/g) ?? []).length <= 5
    && !/size chart|larger size|as you know|vary slightly|display colou?rs|pain|relie[fv]|sizes? (are|is|may)|customer service|may differ|please|before you buy|detergent|wash|first time of use|actual product|\?$/i.test(s);
}

export function listingMeta(p: ListingInput, brandName = 'BuySense'): { title: string; description: string; missing: string[] } {
  const missing: string[] = [];
  if (!p.description) missing.push('description');
  if (!p.specs.length) missing.push('specifications');
  if (!p.category) missing.push('category');
  const name = dropResellerNotes(p.title); // 25 Dec: "Banned From Amazon" and the like are notes to resellers, never page text
  const titleCore = p.brand && !name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${name}` : name;
  const title = clip(`${titleCore} | ${brandName}`.length <= 60 ? `${titleCore} | ${brandName}` : titleCore, 60);
  // 29 Dec: from the cleaned text, never the raw supplier text. Google was shown "Overview: Unique&nbsp;design..." on 107 of 140 product pages.
  const c = cleanDescription(p.description);
  const text = [...c.paragraphs.join(' ').split(/(?<=[.!?])\s/), ...c.bullets.map((x) => x.replace(/^[^:]{2,30}:\s+/, ''))]
    .map((x) => x.replace(META_LABEL, '').trim()).find(saysWhatItIs);
  const facts = (p.specs.length ? p.specs.map((x) => ({ key: x.key, value: `${x.value}${x.unit ? ` ${x.unit}` : ''}` })) : c.facts)
    .filter((x) => x.value.length <= 60 && !/[:：]/.test(x.value) && !/size|in the box|note/i.test(x.key) && !hasUnprovenClaim(x.value)).slice(0, 3).map((x) => `${x.key}: ${x.value}`).join(', ');
  // No sentence that describes the item: the product's own name and stated facts.
  const base = text ?? stripHtml([titleCore, facts].filter(Boolean).map((x) => x.replace(/[.\s]+$/, '')).join('. '));
  const tail = ' Compare current offers and price history.';
  const full = `${base}${/[.!?]$/.test(base) ? '' : '.'}`;
  const description = full.length + tail.length <= 155 ? full + tail : clip(full, 155);
  return { title, description, missing };
}

/** Postgres pattern for search descriptions stored from raw supplier text before 29 Dec: A12 writes those once more. */
export const RAW_META_PATTERN = '&[a-zA-Z#0-9]+;|<[a-z]|^(Overview|Introductions?|Features?|Product information|Product description|Description|Specifications?)\\s*:';

/** Phrases we never publish (S26 truthful claims). */
export const PROHIBITED_CLAIMS: [RegExp, string][] = [
  [/\b(best|lowest) price (guaranteed|ever|anywhere)\b/i, 'unverifiable price claim'],
  [/\b100\s?% (guaranteed|safe|effective)\b/i, 'absolute guarantee'],
  [/\b(cures?|treats?|prevents?) (cancer|diabetes|covid|disease)/i, 'medical claim'],
  [/\b(risk[- ]free|get rich|guaranteed (income|returns|profit))\b/i, 'financial promise'],
  [/\b(official|authori[sz]ed) (dealer|reseller|partner) of\b/i, 'affiliation claim needs proof'],
];

export interface ArticleCheck { ok: boolean; issues: string[] }
export function verifyArticle(a: { title: string; body: string; productIds: string[]; liveProductIds: Set<string>; hasAffiliateOffers: boolean }): ArticleCheck {
  const issues: string[] = [];
  const words = a.body.trim().split(/\s+/).length;
  if (words < 300) issues.push(`too short (${words} words, minimum 300)`);
  for (const [re, why] of PROHIBITED_CLAIMS) if (re.test(a.body) || re.test(a.title)) issues.push(`prohibited claim: ${why}`);
  if (a.hasAffiliateOffers && !/affiliate|commission|we may earn/i.test(a.body)) issues.push('missing affiliate disclosure');
  if (/(?:[$€£₹]\s?\d|\b\d+(?:\.\d{2})?\s?(?:USD|EUR|GBP|INR)\b)/.test(a.body)) issues.push('hard-coded price in text (prices change; link to live offers instead)');
  const dead = a.productIds.filter((id) => !a.liveProductIds.has(id));
  if (dead.length) issues.push(`${dead.length} referenced product(s) not live`);
  return { ok: issues.length === 0, issues };
}

export type EnquiryCategory = 'partner_purchase' | 'order' | 'refund_return' | 'price_alert' | 'privacy' | 'partnership' | 'other';
const RULES: [EnquiryCategory, RegExp][] = [
  ['privacy', /\b(delete|erase|gdpr|dpdp|my data|personal data|unsubscribe)\b/i],
  ['refund_return', /\b(refund|return|exchange|faulty|damaged|broken|warranty)\b/i],
  ['price_alert', /\b(price alert|price drop|alert email|notify me)\b/i],
  ['partnership', /\b(affiliate programme|affiliate program|partnership|advertis|sponsor|collaborat)/i],
  ['order', /\b(order|delivery|shipping|tracking|parcel|package|dispatch)\b/i],
];
export function categoriseEnquiry(text: string): EnquiryCategory {
  for (const [c, re] of RULES) if (re.test(text)) return c;
  return 'other';
}

/** Reply drafts built only from published policy (S19). The owner reviews before anything is sent. */
export function replyDraft(category: EnquiryCategory, ctx: { boughtFromPartner: boolean; contactEmail: string }): string | null {
  if ((category === 'order' || category === 'refund_return') && ctx.boughtFromPartner)
    return 'Thank you for getting in touch. This item was bought from one of our partner stores, which handles payment, delivery, returns and warranty. Please contact the store directly using the details in your order confirmation; they can access your order and resolve this fastest.';
  if (category === 'price_alert')
    return 'Thank you for getting in touch. Every price alert email has a link to stop that alert. If you no longer want any alerts, reply to this message and we will remove them all.';
  if (category === 'privacy')
    return `Thank you for getting in touch. We will act on your privacy request within the time the law allows and confirm by email. If you also want marketing emails stopped, that takes effect immediately. Requests can also be sent to ${ctx.contactEmail}.`;
  return null;
}
