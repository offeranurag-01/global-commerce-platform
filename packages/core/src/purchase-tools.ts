/**
 * Deterministic purchase arithmetic shared by product pages, embeddable widgets, the browser extension page and the API
 * (owner 18 Dec 2026: "total delivered cost", "shopping budget calculator", "supplier quotation calculator").
 * Plain arithmetic only: no prediction, no commission input, nothing invented. Unknown shipping stays unknown.
 */

export interface OfferCost { price: number; shipping: number | null; digital?: boolean }

/** Item price plus delivery, or null when the delivery cost is not known (digital goods ship free). */
export function deliveredTotal(o: OfferCost): number | null {
  if (!Number.isFinite(o.price) || o.price < 0) return null;
  if (o.digital) return round2(o.price);
  if (o.shipping == null || !Number.isFinite(o.shipping) || o.shipping < 0) return null;
  return round2(o.price + o.shipping);
}

/**
 * Sort offers for a "total delivered cost" comparison: offers with a known total first (cheapest total first), then offers
 * whose delivery cost is only shown on the store's site (cheapest item price first). Stable for equal values.
 */
export function sortByDeliveredTotal<T extends OfferCost>(offers: T[]): T[] {
  return offers.map((o, i) => ({ o, i, t: deliveredTotal(o) }))
    .sort((a, b) => (a.t == null ? 1 : 0) - (b.t == null ? 1 : 0) || (a.t ?? a.o.price) - (b.t ?? b.o.price) || a.i - b.i)
    .map((x) => x.o);
}

export interface QuoteInput {
  label?: string;
  unitPrice: number;
  quantity: number;
  /** One-off freight / shipping for the whole order. */
  shipping?: number;
  /** Import duty as a percent of goods value (goods only). */
  dutyPercent?: number;
  /** Sales tax / VAT / GST as a percent of goods + shipping + duty. */
  taxPercent?: number;
  /** Other fixed fees (bank, customs broker, tooling). */
  otherFees?: number;
  /** Delivery lead time in days, shown only for comparison. */
  leadTimeDays?: number;
}
export interface LandedQuote { label: string; goods: number; shipping: number; duty: number; tax: number; fees: number; total: number; perUnit: number; leadTimeDays: number | null; cheapest: boolean; saving: number }

const round2 = (n: number) => Math.round(n * 100) / 100;
const num = (n: unknown, min = 0) => (typeof n === 'number' && Number.isFinite(n) && n >= min ? n : 0);

/** Landed cost of one supplier quotation: goods + shipping + duty + tax + fees, per order and per unit. */
export function landedCost(q: QuoteInput): Omit<LandedQuote, 'cheapest' | 'saving'> {
  const qty = Math.max(1, Math.floor(num(q.quantity, 1) || 1));
  const goods = round2(num(q.unitPrice) * qty);
  const shipping = round2(num(q.shipping));
  const duty = round2(goods * Math.min(num(q.dutyPercent), 500) / 100);
  const fees = round2(num(q.otherFees));
  const tax = round2((goods + shipping + duty) * Math.min(num(q.taxPercent), 100) / 100);
  const total = round2(goods + shipping + duty + tax + fees);
  return { label: (q.label ?? '').trim().slice(0, 60) || 'Quote', goods, shipping, duty, tax, fees, total, perUnit: round2(total / qty), leadTimeDays: q.leadTimeDays != null && Number.isFinite(q.leadTimeDays) ? Math.max(0, Math.round(q.leadTimeDays)) : null };
}

/** Compare up to 10 quotations by landed cost per unit (quantities can differ). The cheapest is marked; savings are vs the dearest. */
export function compareLandedCosts(quotes: QuoteInput[]): LandedQuote[] {
  const rows = quotes.slice(0, 10).filter((q) => num(q.unitPrice) > 0).map(landedCost);
  if (!rows.length) return [];
  const best = Math.min(...rows.map((r) => r.perUnit)); const worst = Math.max(...rows.map((r) => r.perUnit));
  return rows.map((r) => ({ ...r, cheapest: r.perUnit === best, saving: r.perUnit === best && rows.length > 1 ? round2(worst - best) : 0 }));
}

/** Price Watch: how long a watch runs. Owner 18 Dec: repeat visits, so a watch can run up to 90 days. */
export const WATCH_DAYS = [30, 60, 90] as const;
export type WatchDays = (typeof WATCH_DAYS)[number];

/** Embeddable widgets offered to other websites (free). Kept here so the /widgets page, the loader and tests agree. */
export const WIDGETS = [
  { id: 'price', name: 'Price comparison', needs: 'product', path: '/embed/price', about: 'Every live offer for one product with total delivered cost and the buy-now-or-wait verdict.' },
  { id: 'compare', name: 'Product comparison', needs: 'products', path: '/embed/compare', about: 'Two to four products side by side: specifications and lowest live price.' },
  { id: 'recommend', name: 'Product recommendations', needs: 'query', path: '/embed/recommend', about: 'Top matching products for a topic, ranked by relevance and price. Commission never changes the order.' },
  { id: 'budget', name: 'Shopping budget calculator', needs: null, path: '/embed/budget', about: 'Visitors enter a budget and a shopping list; BuySense picks the cheapest real offer for each item that fits.' },
  { id: 'quote', name: 'Supplier quotation calculator', needs: null, path: '/embed/quote', about: 'Landed cost per unit across supplier quotes: price, freight, duty, tax and fees.' },
  { id: 'sourcing', name: 'Sourcing assistant', needs: null, path: '/embed/sourcing', about: 'Visitors write what their business needs to buy and continue in the free BuySense purchasing assistant. For associations, trade sites and suppliers.' },
] as const;
export type WidgetId = (typeof WIDGETS)[number]['id'];
