import { describe, it, expect } from 'vitest';
import { PRODUCT_SUMMARIES } from '../lib/product-summaries';

// AdSense thin-content fix (25 Dec 2026): our own summaries repeat no supplier claim and promise nothing.
describe('product summaries', () => {
  it('each has real text and a short meta description', () => {
    for (const [id, s] of Object.entries(PRODUCT_SUMMARIES)) {
      expect(id).toMatch(/^[0-9a-f-]{36}$/);
      expect(s.paragraphs.join(' ').split(/\s+/).length, id).toBeGreaterThanOrEqual(40);
      expect(s.meta.length, id).toBeLessThanOrEqual(160);
    }
  });
  it('no prices, ratings, guarantees or supplier quality and safety claims', () => {
    for (const s of Object.values(PRODUCT_SUMMARIES)) for (const t of [...s.paragraphs, s.meta]) {
      expect(t).not.toMatch(/[$£€₹]\s?\d|\bstars?\b|guarantee|high quality|non-toxic|no harm|protects? (you|your skin) from|blocks? uv|best price|delivered in/i);
    }
  });
});
