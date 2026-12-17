/**
 * "Buy now or wait?" — the WHEN of purchasing intelligence.
 *
 * Deterministic and honest: it only describes where today's price sits against the prices we actually recorded.
 * It never predicts a future price, never uses commission, and says "not enough data" rather than guess.
 */

/** One recorded price. Prices are stored when they CHANGE, so each offer's price holds until its next point. */
export type PricePoint = { price: number; currency: string; observedAt: string | Date; offerId?: string;
  /** For offers no longer live: the last time the offer was seen; its price stops counting after this. */
  validUntil?: string | Date | null };

export type BuyTimingVerdict = 'good_price' | 'typical' | 'high' | 'not_enough_data';

export type BuyTiming = {
  verdict: BuyTimingVerdict;
  headline: string;
  reason: string;
  currency: string | null;
  current: number | null;
  low: number | null;
  high: number | null;
  median: number | null;
  /** Today's price vs the median daily low, in percent (negative = cheaper than usual). */
  vsMedianPct: number | null;
  daysTracked: number;
  observations: number;
  windowDays: number;
};

export const BUY_TIMING_RULES = {
  windowDays: 90,
  minDaysTracked: 14,
  /** Within this % of the lowest daily price in the window counts as a good price. */
  nearLowPct: 2,
  /** This % or more above the median daily price counts as high. */
  highPct: 10,
} as const;

const DAY = 86_400_000;
const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * @param history every recorded offer price for the product (any offers, any currencies)
 * @param current today's lowest live offer for the product, or null if none
 */
export function buyTiming(history: PricePoint[], current: { price: number; currency: string } | null, now: Date = new Date()): BuyTiming {
  const R = BUY_TIMING_RULES;
  const base = { currency: current?.currency ?? null, current: current ? round2(current.price) : null, low: null, high: null, median: null, vsMedianPct: null, windowDays: R.windowDays };
  if (!current || !(current.price > 0)) {
    return { ...base, verdict: 'not_enough_data', headline: 'No live price', reason: 'There is no live offer to judge right now.', daysTracked: 0, observations: 0 };
  }
  const nowT = now.getTime();
  const since = nowT - R.windowDays * DAY;
  const pts = history
    .map((h) => ({ price: Number(h.price), t: new Date(h.observedAt).getTime(), currency: h.currency, offer: h.offerId ?? '_', until: h.validUntil ? new Date(h.validUntil).getTime() : Infinity }))
    .filter((h) => h.currency === current.currency && h.price > 0 && Number.isFinite(h.t) && h.t <= nowT)
    .sort((a, b) => a.t - b.t);

  // Each offer's price holds from one change to the next. For every day in the window, the daily low is the lowest
  // price any offer had that day ("the best price you could have paid"). Today is today's live price.
  const byOffer = new Map<string, { price: number; t: number; until: number }[]>();
  for (const p of pts) { const l = byOffer.get(p.offer) ?? []; l.push(p); byOffer.set(p.offer, l); }
  const dayKey = (t: number) => new Date(t).toISOString().slice(0, 10);
  const firstT = pts[0]?.t;
  const daily = new Map<string, number>();
  if (firstT !== undefined) {
    const startDay = Date.parse(`${dayKey(Math.max(firstT, since))}T00:00:00Z`);
    for (let d = startDay; d < Date.parse(`${dayKey(nowT)}T00:00:00Z`); d += DAY) {
      const end = d + DAY;
      let min = Infinity;
      for (const list of byOffer.values()) {
        let last: number | undefined;
        for (const p of list) { if (p.t < end) { if (p.t >= d) min = Math.min(min, p.price); last = p.price; } else break; }
        if (last !== undefined && list[0]!.until >= d) min = Math.min(min, last);
      }
      if (min < Infinity) daily.set(dayKey(d), min);
    }
  }
  daily.set(dayKey(nowT), current.price);
  const daysTracked = firstT === undefined ? 0 : Math.floor((nowT - firstT) / DAY);
  if (daysTracked < R.minDaysTracked) {
    const from = firstT !== undefined ? ` since ${new Date(firstT).toLocaleDateString('en', { day: 'numeric', month: 'short', timeZone: 'UTC' })}` : '';
    return { ...base, verdict: 'not_enough_data', headline: 'Still learning this price',
      reason: `We have tracked this price${from}. We need at least ${R.minDaysTracked} days of prices before we say whether it is a good time to buy. Set a price alert to hear about drops.`,
      daysTracked, observations: pts.length };
  }

  const values = [...daily.values()].sort((a, b) => a - b);
  const low = values[0]!; const high = values[values.length - 1]!;
  const mid = Math.floor(values.length / 2);
  const median = values.length % 2 ? values[mid]! : (values[mid - 1]! + values[mid]!) / 2;
  const cur = current.price;
  const vsMedianPct = Math.round(((cur - median) / median) * 1000) / 10;
  const window = Math.min(daysTracked, R.windowDays);
  const stats = { low: round2(low), high: round2(high), median: round2(median), vsMedianPct, daysTracked, observations: pts.length };

  if (cur <= low * (1 + R.nearLowPct / 100)) {
    return { ...base, ...stats, verdict: 'good_price', headline: cur <= low ? `Lowest price in ${window} days` : `Near the ${window}-day low`,
      reason: `Today's price is ${cur <= low ? 'the lowest' : `within ${R.nearLowPct}% of the lowest`} we have recorded in the last ${window} days. Past prices do not guarantee future ones.` };
  }
  if (vsMedianPct >= R.highPct) {
    return { ...base, ...stats, verdict: 'high', headline: `${vsMedianPct}% above its usual price`,
      reason: `Over the last ${window} days this usually cost about ${round2(median)} ${current.currency}. If you can wait, set a price alert and we will email you when it drops.` };
  }
  return { ...base, ...stats, verdict: 'typical', headline: 'A typical price',
    reason: `Today's price is close to what it usually costs (${vsMedianPct > 0 ? '+' : ''}${vsMedianPct}% vs the ${window}-day median). The lowest we recorded was ${round2(low)} ${current.currency}.` };
}
