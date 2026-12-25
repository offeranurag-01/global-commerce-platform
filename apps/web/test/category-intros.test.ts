import { describe, it, expect } from 'vitest';
import { CATEGORIES } from '@gacp/core';
import { CATEGORY_INTROS, introWords } from '../lib/category-intros';

// AdSense thin-content fix (25 Dec 2026): every category page carries its own original introduction.
describe('category intros', () => {
  it('every category has an intro of at least 110 words', () => {
    for (const c of CATEGORIES) {
      const i = CATEGORY_INTROS[c.slug];
      expect(i, c.slug).toBeDefined();
      expect(introWords(i), c.slug).toBeGreaterThanOrEqual(110);
    }
  });
  it('no two intros share a sentence, and none states a price, rating or delivery time', () => {
    const seen = new Set<string>();
    for (const i of Object.values(CATEGORY_INTROS)) for (const t of [...i.lead, ...i.checks]) {
      expect(seen.has(t), t).toBe(false); seen.add(t);
      expect(t).not.toMatch(/[$£€₹]\s?\d|\b\d+(\.\d)?\s?stars?\b|\bdelivered in \d|\bbest price\b|\bguarantee/i);
    }
  });
});
