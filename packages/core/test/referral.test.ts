import { describe, it, expect } from 'vitest';
import { marginHeadroom, friendDiscount, referrerReward, referralTerms, floorMoney, DEFAULT_REFERRAL_TERMS as T } from '../src/index.js';

describe('referral maths (A38)', () => {
  it('headroom counts only lines with a known minimum price', () => {
    expect(marginHeadroom([{ price: 50, minPrice: 40, quantity: 2 }, { price: 30, minPrice: null, quantity: 1 }, { price: 10, minPrice: 12, quantity: 1 }])).toBe(20);
  });
  it('friend discount is 5%, at most $5, never above headroom, rounded down', () => {
    expect(friendDiscount(60, 100, T, 1)).toBe(3);
    expect(friendDiscount(300, 100, T, 1)).toBe(5);
    expect(friendDiscount(300, 0.37, T, 1)).toBe(0.37);
    expect(friendDiscount(300, 0, T, 1)).toBe(0);
    expect(friendDiscount(1000, 1000, T, 0.8)).toBe(4); // $5 cap in another currency
  });
  it('referrer reward is 5% of the friend\'s subtotal, at most $5', () => {
    expect(referrerReward(33.33, T, 1)).toBe(1.66);
    expect(referrerReward(500, T, 1)).toBe(5);
  });
  it('settings are clamped and fall back to the defaults', () => {
    expect(referralTerms({ friendPct: 90, friendMaxUsd: -1, enabled: false })).toMatchObject({ enabled: false, friendPct: 20, friendMaxUsd: 5 });
    expect(floorMoney(1.239)).toBe(1.23);
  });
});
