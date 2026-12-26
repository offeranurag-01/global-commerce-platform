import { describe, it, expect } from 'vitest';
import { cleanDescription, feedDescription, hasUnprovenClaim } from '../src/index.js';

// Merchant Center "Misrepresentation" (25 Dec 2026): supplier claims we cannot prove never reach a page or the feed.
describe('unproven supplier claims', () => {
  const raw = 'Overview:&nbsp;Unique&nbsp;design,&nbsp;stylish&nbsp;and&nbsp;beautiful. Made of 100% cotton, soft to wear. High quality material, non-toxic and no harm to the body. Isolates the skin from ultraviolet rays. Size: 30 x 20 cm.';
  it('drops the claim sentences and keeps the facts', () => {
    const c = cleanDescription(raw);
    const text = [...c.paragraphs, ...c.bullets].join(' ');
    expect(text).toContain('100% cotton');
    expect(text).not.toMatch(/high quality|non-toxic|no harm|ultraviolet|unique design/i);
  });
  it('feed text is clean, has no HTML entities, and falls back to the title', () => {
    const d = feedDescription(raw, 'Cotton bag');
    expect(d).not.toMatch(/&nbsp;|&amp;|<[a-z]/i);
    expect(d).not.toMatch(/high quality|non-toxic|ultraviolet/i);
    expect(feedDescription('High quality. 100% brand new.', 'Cotton bag')).toBe('Cotton bag');
  });
  it('flags claim titles, not material facts', () => {
    expect(hasUnprovenClaim('Matte Protective Stick Protects UV Rays')).toBe(true);
    expect(hasUnprovenClaim('Non-toxic press-on nails')).toBe(true);
    expect(hasUnprovenClaim('100% cotton tote bag')).toBe(false);
    expect(hasUnprovenClaim('Magnetic cable clip')).toBe(false);
  });
});
