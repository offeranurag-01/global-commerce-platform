import { describe, it, expect } from 'vitest';
import { buyTiming, type PricePoint } from '../src/buy-timing.js';

const now = new Date('2026-12-17T12:00:00Z');
const daysAgo = (n: number) => new Date(now.getTime() - n * 86_400_000).toISOString();
const series = (prices: number[], currency = 'USD', offerId = 'a'): PricePoint[] => prices.map((price, i) => ({ price, currency, offerId, observedAt: daysAgo(prices.length - i) }));

describe('buyTiming (when to buy, deterministic)', () => {
  it('says not enough data with under 14 days of history', () => {
    const r = buyTiming(series([20, 21, 19, 20, 22, 20]), { price: 19, currency: 'USD' }, now);
    expect(r.verdict).toBe('not_enough_data');
    expect(r.reason).toMatch(/at least 14 days/);
  });
  it('says not enough data with no live price', () => {
    expect(buyTiming(series(Array(30).fill(20)), null, now).verdict).toBe('not_enough_data');
  });
  it('flags a good price at the 90-day low', () => {
    const r = buyTiming(series([25, 24, 26, 25, 23, 25, 24, 26, 25, 24, 25, 25, 24, 26, 25, 24, 25, 25, 24, 25]), { price: 22.9, currency: 'USD' }, now);
    expect(r.verdict).toBe('good_price');
    expect(r.headline).toMatch(/Lowest price/);
    expect(r.low).toBe(22.9);
  });
  it('flags a high price 10%+ above the median', () => {
    const r = buyTiming(series(Array(20).fill(20)), { price: 23, currency: 'USD' }, now);
    expect(r.verdict).toBe('high');
    expect(r.vsMedianPct).toBe(15);
  });
  it('calls a price near the median typical', () => {
    const r = buyTiming(series([18, 20, 20, 21, 20, 19, 20, 22, 20, 20, 20, 21, 20, 20, 20]), { price: 20.5, currency: 'USD' }, now);
    expect(r.verdict).toBe('typical');
  });
  it('uses the daily lowest across offers and ignores other currencies and old points', () => {
    const h: PricePoint[] = [...series(Array(20).fill(30), 'USD', 'a'), ...series(Array(20).fill(20), 'USD', 'b'), ...series(Array(20).fill(5), 'INR', 'c'),
      { price: 1, currency: 'USD', offerId: 'd', observedAt: daysAgo(200), validUntil: daysAgo(150) }];
    const r = buyTiming(h, { price: 20, currency: 'USD' }, now);
    expect(r.low).toBe(20);
    expect(r.median).toBe(20);
    expect(r.verdict).toBe('good_price');
  });
  it('carries a price forward between changes (history stores changes only)', () => {
    const h: PricePoint[] = [{ price: 40, currency: 'USD', offerId: 'a', observedAt: daysAgo(60) }, { price: 30, currency: 'USD', offerId: 'a', observedAt: daysAgo(30) }];
    const r = buyTiming(h, { price: 30, currency: 'USD' }, now);
    expect(r.daysTracked).toBe(60);
    expect(r.median).toBe(30);
    expect(r.high).toBe(40);
    expect(r.verdict).toBe('good_price');
  });
  it('stops counting a delisted offer after it was last seen', () => {
    const h: PricePoint[] = [...series(Array(40).fill(25), 'USD', 'a'), { price: 10, currency: 'USD', offerId: 'z', observedAt: daysAgo(40), validUntil: daysAgo(35) }];
    const r = buyTiming(h, { price: 25, currency: 'USD' }, now);
    expect(r.low).toBe(10);
    expect(r.median).toBe(25);
    expect(r.verdict).toBe('typical');
  });
  it('never predicts the future', () => {
    for (const p of [15, 20, 30]) expect(buyTiming(series(Array(20).fill(20)), { price: p, currency: 'USD' }, now).reason).not.toMatch(/will (drop|rise|fall)/i);
  });
});
