/**
 * Referral reward (owner decision 15 Dec 2026: "suggest and apply keeping our margins in mind").
 * Pure maths, shared by the API (checkout) and the worker (A38). Every discount is capped by the
 * margin headroom of the order: no line may end below its minimum-margin price (offers.min_price),
 * and a line with no known minimum price has no headroom at all.
 */
export interface ReferralTerms { enabled: boolean; friendPct: number; friendMaxUsd: number; referrerPct: number; referrerMaxUsd: number; holdDays: number; voucherDays: number }
export const DEFAULT_REFERRAL_TERMS: ReferralTerms = { enabled: true, friendPct: 5, friendMaxUsd: 5, referrerPct: 5, referrerMaxUsd: 5, holdDays: 30, voucherDays: 180 };

export function referralTerms(v: unknown): ReferralTerms {
  const o = (v && typeof v === 'object' ? v : {}) as Partial<ReferralTerms>;
  const n = (x: unknown, d: number, max: number) => (typeof x === 'number' && Number.isFinite(x) && x >= 0 ? Math.min(x, max) : d);
  const D = DEFAULT_REFERRAL_TERMS;
  return { enabled: o.enabled !== false, friendPct: n(o.friendPct, D.friendPct, 20), friendMaxUsd: n(o.friendMaxUsd, D.friendMaxUsd, 50),
    referrerPct: n(o.referrerPct, D.referrerPct, 20), referrerMaxUsd: n(o.referrerMaxUsd, D.referrerMaxUsd, 50), holdDays: n(o.holdDays, D.holdDays, 365), voucherDays: n(o.voucherDays, D.voucherDays, 730) };
}

export interface DiscountLine { price: number; minPrice: number | null; quantity: number }
/** Total amount the order can be discounted without any line going below its minimum-margin price. */
export function marginHeadroom(lines: DiscountLine[]): number {
  return lines.reduce((s, l) => s + (l.minPrice == null ? 0 : Math.max(0, l.price - l.minPrice) * l.quantity), 0);
}
/** Rounds DOWN to the currency's minor unit, so a discount never exceeds a cap by a rounding step. */
export function floorMoney(n: number, minorUnits = 2): number { const f = 10 ** minorUnits; return Math.floor(n * f + 1e-9) / f; }

/** Friend discount: pct of the subtotal, at most maxUsd (in order currency), never more than the headroom. */
export function friendDiscount(subtotal: number, headroom: number, t: ReferralTerms, usdToOrder: number, mu = 2): number {
  return floorMoney(Math.max(0, Math.min(subtotal * t.friendPct / 100, t.friendMaxUsd * usdToOrder, headroom)), mu);
}
/** Referrer voucher value earned from a friend's order subtotal. */
export function referrerReward(subtotal: number, t: ReferralTerms, usdToOrder: number, mu = 2): number {
  return floorMoney(Math.max(0, Math.min(subtotal * t.referrerPct / 100, t.referrerMaxUsd * usdToOrder)), mu);
}
