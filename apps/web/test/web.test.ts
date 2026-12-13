import { describe, it, expect } from 'vitest';
import { TOOLS } from '../lib/tools';
import { CALCULATORS, tvSize, acBtu, runningCost, tco, lensFit, parseItems } from '../lib/calc';
import { parseQuery } from '../lib/assistant';
import { LEGAL } from '../lib/legal';

describe('free tools (S13)', () => {
  it('lists exactly 40 tools numbered 1..40', () => {
    expect(TOOLS).toHaveLength(40);
    expect(TOOLS.map((t) => t.n)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });
  it('every live tool has a working calculator and every calculator produces output', () => {
    for (const t of TOOLS.filter((x) => x.status === 'live')) {
      const c = CALCULATORS[t.slug];
      expect(c, t.slug).toBeDefined();
      const rows = c!.compute(Object.fromEntries(c!.fields.map((f) => [f.key, f.default])));
      expect(rows.length, t.slug).toBeGreaterThan(0);
      for (const r of rows) expect(r.value).not.toMatch(/NaN|Infinity/);
    }
  });
  it('calculations are correct', () => {
    expect(tvSize(100, 'in').smpte30).toBeCloseTo(61.48, 1); // 2·100·tan15° ÷ cos(atan(9/16))
    expect(acBtu(200, 'Normal', 2, false).btu).toBe(4000);
    expect(acBtu(200, 'Very sunny', 4, true).btu).toBeCloseTo(4400 + 1200 + 4000);
    expect(runningCost(1000, 1, 10).perYear).toBeCloseTo(3650);
    expect(tco(1000, 50, 30, 4, 200).total).toBe(1120);
    expect(lensFit('Sony E / FE', 'Canon EF / EF-S')).toMatch(/^Adaptable/);
    expect(lensFit('Canon EF / EF-S', 'Sony E / FE')).toMatch(/^Not practical/);
    expect(parseItems('Netflix, 9.99\nSpotify 10')).toEqual([{ name: 'Netflix', amount: 9.99 }, { name: 'Spotify', amount: 10 }]);
  });
});

describe('assistant query parsing (S12)', () => {
  it('extracts budget, currency and intent from the spec examples', () => {
    expect(parseQuery('I need a laptop under $800 for video editing')).toMatchObject({ maxPrice: 800, currency: 'USD', terms: 'laptop video editing' });
    expect(parseQuery('Find a birthday gift for my father under ₹2,000')).toMatchObject({ maxPrice: 2000, currency: 'INR', intent: 'gift' });
    expect(parseQuery('Find me a cheaper alternative to this software').intent).toBe('alternative');
    expect(parseQuery('Compare these five AI tools').intent).toBe('compare');
    expect(parseQuery('Build a gaming computer within my budget').intent).toBe('build');
  });
});

describe('policy pages (S28)', () => {
  it('has all 14 required pages', () => {
    expect(Object.keys(LEGAL).sort()).toEqual(['about', 'advertising-disclosure', 'affiliate-disclosure', 'contact', 'cookies', 'digital-downloads', 'editorial-methodology', 'intellectual-property', 'privacy', 'responsible-ai', 'returns', 'seller-information', 'shipping', 'terms'].sort());
  });
});
