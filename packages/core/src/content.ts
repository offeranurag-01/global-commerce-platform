/**
 * Deterministic content helpers (S14, S16, S19): listings, verification and support triage.
 * Nothing here invents facts: text is assembled only from stored product data and policy text.
 */

import { dropResellerNotes } from './listing-text.js';

export interface ListingInput { title: string; brand: string | null; category: string | null; description: string | null; specs: { key: string; value: string; unit: string | null }[] }

const clip = (s: string, n: number) => (s.length <= n ? s : `${s.slice(0, n - 1).replace(/\s+\S*$/, '')}…`);

export function listingMeta(p: ListingInput, brandName = 'BuySense'): { title: string; description: string; missing: string[] } {
  const missing: string[] = [];
  if (!p.description) missing.push('description');
  if (!p.specs.length) missing.push('specifications');
  if (!p.category) missing.push('category');
  const name = dropResellerNotes(p.title); // 25 Dec: "Banned From Amazon" and the like are notes to resellers, never page text
  const titleCore = p.brand && !name.toLowerCase().includes(p.brand.toLowerCase()) ? `${p.brand} ${name}` : name;
  const title = clip(`${titleCore} | ${brandName}`.length <= 60 ? `${titleCore} | ${brandName}` : titleCore, 60);
  const firstSentence = p.description?.split(/(?<=[.!?])\s/)[0]?.trim();
  const specText = p.specs.slice(0, 3).map((s) => `${s.key}: ${s.value}${s.unit ? ` ${s.unit}` : ''}`).join(', ');
  const base = firstSentence && firstSentence.length >= 40 ? firstSentence : [firstSentence, specText].filter(Boolean).join('. ');
  const description = clip(`${base || titleCore}${base.endsWith('.') ? '' : '.'} Compare current offers and price history.`, 155);
  return { title, description, missing };
}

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
