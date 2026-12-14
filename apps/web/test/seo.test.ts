import { describe, it, expect } from 'vitest';
import { CATEGORIES } from '@gacp/core';
import { GUIDES } from '../lib/guides';
import { TOOLS, toolHref } from '../lib/tools';
import { categoryDescription, guideLd, ldJson } from '../lib/seo';
import { tvSize, acBtu, runningCost } from '../lib/calc';

describe('buying guides (S16 launch SEO)', () => {
  it('have unique slugs, short meta descriptions and valid links', () => {
    expect(new Set(GUIDES.map((g) => g.slug)).size).toBe(GUIDES.length);
    for (const g of GUIDES) {
      expect(g.description.length, g.slug).toBeLessThanOrEqual(160);
      expect(g.title.length, g.slug).toBeLessThanOrEqual(70);
      expect(CATEGORIES.some((c) => c.slug === g.category), g.slug).toBe(true);
      for (const t of g.tools) expect(toolHref(TOOLS.find((x) => x.slug === t)!), `${g.slug} → ${t}`).toBeTruthy();
      expect(g.faq.length).toBeGreaterThan(0);
    }
  });
  it('quote figures that match our own calculators', () => {
    expect(tvSize(98, 'in').smpte30).toBeCloseTo(60, 0);
    expect(tvSize(98, 'in').thx40).toBeCloseTo(82, 0);
    expect(tvSize(120, 'in').smpte30).toBeCloseTo(74, 0);
    expect(acBtu(150, 'Normal', 2, false).btu).toBe(3000);
    expect(runningCost(1500, 4, 1).kwhDay).toBe(6);
  });
  it('produce Article, FAQPage and BreadcrumbList JSON-LD safe to embed', () => {
    const ld = guideLd(GUIDES[0]!);
    expect(ld.map((x) => x['@type'])).toEqual(['Article', 'FAQPage', 'BreadcrumbList']);
    expect(ldJson({ a: '</script>' })).not.toContain('</script>');
  });
  it('category descriptions stay within 160 characters', () => {
    for (const c of CATEGORIES) expect(categoryDescription(c.name, c.children).length, c.slug).toBeLessThanOrEqual(160);
  });
});
