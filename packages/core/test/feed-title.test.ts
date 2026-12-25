import { describe, it, expect } from 'vitest';
import { cleanFeedTitle } from '../src/feeds.js';

describe('cleanFeedTitle (Merchant Center "additional text")', () => {
  it('drops sales words and keeps the product words', () => {
    expect(cleanFeedTitle("Men's New Shoulder Bag, Crossbody Bag New Product With Card Bag, PU Material")).toBe("Men's Shoulder Bag, Crossbody Bag With Card Bag, PU Material");
    expect(cleanFeedTitle('2024 New Hot Sale USB Heated Blanket Shawl')).toBe('USB Heated Blanket Shawl');
    expect(cleanFeedTitle('Ceramic Mug (11oz, 15oz)')).toBe('Ceramic Mug (11oz, 15oz)');
    expect(cleanFeedTitle('Newborn Baby Blanket')).toBe('Newborn Baby Blanket');
    expect(cleanFeedTitle('Hotel Towel Set Free Shipping')).toBe('Hotel Towel Set');
  });
  it('drops notes meant for other resellers', () => {
    expect(cleanFeedTitle('2 Wall-mounted Bathroom Shelves, Banned From Amazon')).toBe('2 Wall-mounted Bathroom Shelves');
  });
  it('cuts long titles at a word boundary', () => {
    const t = cleanFeedTitle('Portable '.repeat(30) + 'Printer', 50);
    expect(t.length).toBeLessThanOrEqual(50);
    expect(t.endsWith('Portable')).toBe(true);
  });
  it('never returns an empty title', () => {
    expect(cleanFeedTitle('New Hot Sale')).toBe('New Hot Sale');
  });
});
