/**
 * Deterministic query understanding for the shopping assistant (S12).
 * Works without any AI provider: extracts budget, currency and intent, then the
 * page searches the real catalogue. With LLM_API_KEY set, the same retrieved
 * products are passed to the model for explanation — never invented ones.
 */
const CUR: Record<string, string> = { '$': 'USD', 'usd': 'USD', '₹': 'INR', 'rs': 'INR', 'inr': 'INR', 'rupees': 'INR', '£': 'GBP', 'gbp': 'GBP', '€': 'EUR', 'eur': 'EUR', 'aud': 'AUD', 'cad': 'CAD', 'sgd': 'SGD', 'aed': 'AED', '¥': 'JPY', 'jpy': 'JPY' };
const STOP = new Set('i me my we need want looking for find a an the to of with and or under below less than within budget around about cheap cheaper best good please some that this which is are can you show me get buy recommend suggest compare company employees'.split(' '));

export interface ParsedQuery { terms: string; maxPrice: number | null; currency: string | null; intent: 'compare' | 'alternative' | 'gift' | 'build' | 'search'; raw: string }

export function parseQuery(raw: string): ParsedQuery {
  const text = raw.slice(0, 500);
  let maxPrice: number | null = null, currency: string | null = null;
  const m = text.match(/(?:under|below|less than|within|up to|max(?:imum)?|budget(?: of)?)\s*([$₹£€¥]|rs\.?|usd|inr|gbp|eur|aud|cad|sgd|aed|jpy)?\s*([\d,]+(?:\.\d+)?)\s*(k)?\s*(usd|inr|rupees|gbp|eur|aud|cad|sgd|aed|jpy)?/i);
  if (m) {
    maxPrice = Number(m[2]!.replace(/,/g, '')) * (m[3] ? 1000 : 1);
    const c = (m[1] ?? m[4] ?? '').toLowerCase().replace('.', '');
    currency = CUR[c] ?? null;
  }
  const lower = text.toLowerCase();
  const intent = /\bcompare|vs\.?\b|versus/.test(lower) ? 'compare' : /alternative|cheaper|instead of/.test(lower) ? 'alternative' : /gift|present/.test(lower) ? 'gift' : /\bbuild\b/.test(lower) ? 'build' : 'search';
  const terms = lower.replace(m?.[0]?.toLowerCase() ?? '', ' ').replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)).slice(0, 8).join(' ');
  return { terms, maxPrice, currency, intent, raw: text };
}
