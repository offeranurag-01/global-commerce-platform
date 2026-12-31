/**
 * Public page of open requirements (owner 31 Dec 2026, attraction mission, point 1). Pure rules, no database.
 * What the public sees never names the buyer or a contact. The official notice link is shown to registered businesses only.
 */
const EMAIL = /[a-z0-9._%+-]+@[a-z0-9.-]+\.[a-z]{2,}/gi;
const LINK = /\b(?:https?:\/\/|www\.)\S+/gi;
const PHONE = /\+?\d[\d ()-]{8,}\d/g;
const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const tidy = (s: string) => s.replace(/\(\s*\)|\[\s*\]/g, ' ').replace(/\s+([,.;:])/g, '$1').replace(/\s+/g, ' ').replace(/^[\s,;:\-–|/]+|[\s,;:\-–|/]+$/g, '').trim();

/** A notice title without the buyer's name, email addresses, links or phone numbers. Null when nothing useful is left. */
export function publicRequirementTitle(title: string, buyerName?: string | null): string | null {
  let t = title.replace(EMAIL, ' ').replace(LINK, ' ').replace(PHONE, ' ');
  const name = (buyerName ?? '').trim();
  if (name.length >= 3) t = t.replace(new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name).replace(/\s+/g, '\\s+')}(?:['’]s)?(?![\\p{L}\\p{N}])`, 'giu'), ' ');
  t = tidy(t);
  return (t.match(/\p{L}/gu)?.length ?? 0) >= 4 ? t : null;
}

/** Where a notice was published and the licence that lets us show it. Sources without a known licence are not shown. */
export function requirementSource(source: string): { name: string; licence: string } | null {
  if (source === 'contracts_finder_tender') return { name: 'UK Contracts Finder', licence: 'Open Government Licence v3.0' };
  if (source === 'worldbank') return { name: 'World Bank procurement notices', licence: 'CC BY 4.0' };
  if (/^ocp_\d+$/.test(source)) return { name: 'Open Contracting Data Registry', licence: 'the publisher’s open licence' };
  return null;
}

// Words that fit nearly every notice or catalogue say nothing about a match.
const COMMON = new Set(['and', 'for', 'the', 'with', 'from', 'supply', 'supplies', 'supplier', 'suppliers', 'service', 'services', 'product', 'products', 'provision', 'purchase', 'contract',
  'tender', 'framework', 'equipment', 'system', 'systems', 'other', 'general', 'delivery', 'new', 'all', 'various', 'goods', 'works', 'maintenance', 'installation', 'support', 'management']);
const words = (s: string) => s.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').split(/[^\p{L}\p{N}]+/u).filter((w) => w.length >= 3 && !COMMON.has(w)).map((w) => (w.length > 4 ? w.replace(/s$/, '') : w));

/** What the supplier sells, as plain words. */
export const sellingWords = (parts: string[]): Set<string> => new Set(parts.flatMap(words));
/** The supplier's own words found in the requirement; empty when it does not fit. */
export function requirementFit(sells: Set<string>, title: string, trade?: string | null): string[] {
  return [...new Set(words(`${title} ${trade ?? ''}`))].filter((w) => sells.has(w));
}

const DOMAIN = /\b[a-z0-9-]*[a-z][a-z0-9-]*\.(?:com|org|net|biz|info|shop|store|online|io|co\.[a-z]{2}|com\.[a-z]{2})\b(?:\/\S*)?/gi;
/** A company's own description or item name for our public pages: contacts taken out, because enquiries go through BuySense. */
export const withoutContacts = (text: string): string => text.replace(EMAIL, ' ').replace(LINK, ' ').replace(DOMAIN, ' ').replace(PHONE, (m) => (m.replace(/\D/g, '').length >= 10 ? ' ' : m)).replace(/[ \t]+/g, ' ').trim();

/** Why a text can't be shown in public, or null. Private deals go through BuySense, so names and contacts stay out; the writer corrects it, we don't rewrite. */
export function publicTextProblem(text: string, company?: string | null): string | null {
  const has = (re: RegExp) => new RegExp(re.source, 'i').test(text);
  if (has(EMAIL)) return 'Please leave out email addresses. Everyone contacts you through BuySense.';
  if (has(LINK) || /\b[a-z0-9-]*[a-z][a-z0-9-]*\.(com|org|net|biz|info|shop|store|online|io|in|co\.[a-z]{2}|com\.[a-z]{2})\b/i.test(text)) return 'Please leave out web addresses. Everyone contacts you through BuySense.';
  if ((text.match(PHONE) ?? []).some((m) => m.replace(/\D/g, '').length >= 10)) return 'Please leave out phone numbers. Everyone contacts you through BuySense.';
  const name = (company ?? '').trim();
  if (name.length >= 3 && new RegExp(`(?<![\\p{L}\\p{N}])${escapeRe(name).replace(/\s+/g, '\\s+')}(?![\\p{L}\\p{N}])`, 'iu').test(text)) return 'Please leave out your company name. We share it once an order is final and both sides have agreed to our terms.';
  return null;
}

/** A price in a public text (a currency sign or code beside a number). Private deals: the buyer sees only our own quotation. */
export const namesPrice = (text: string): boolean => /(?:[$€£₹¥]|\b(?:usd|eur|gbp|inr|rs\.?|aed|cny|jpy|cad|aud|sgd|rupees|dollars|euros?|pounds)(?![a-z]))\s*\d|\d[\d.,]*\s*(?:[$€£₹¥]|(?:usd|eur|gbp|inr|rs|aed|cny|jpy|cad|aud|sgd|rupees|dollars|euros?)\b)/i.test(text);

export const OFFER_KINDS = { surplus: 'Surplus stock', capacity: 'Free production capacity', distributor: 'Distributors wanted' } as const;
export type OfferKind = keyof typeof OFFER_KINDS;
/** Short reference a buyer and our team can quote. */
export const offerRef = (id: string) => id.replace(/-/g, '').slice(0, 8).toUpperCase();
