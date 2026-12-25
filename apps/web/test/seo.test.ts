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
  it('B2B sourcing guides end at the tagged quote request form (owner 25 Dec, SEO)', () => {
    const b2b = GUIDES.filter((g) => g.cta);
    expect(b2b.length).toBeGreaterThanOrEqual(5);
    for (const g of b2b) {
      expect(g.cta!.href, g.slug).toBe(`/rfq/new?utm_source=guide&utm_medium=organic&utm_campaign=guide-${g.slug}`);
      expect(g.cta!.text).toContain('can’t promise');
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

import { GIFT_COLLECTIONS, NEW_YEAR_COLLECTIONS, christmasActive } from '../lib/christmas';
describe('Christmas collections', () => {
  it('have unique slugs, valid categories and short descriptions', () => {
    expect(new Set(GIFT_COLLECTIONS.map((g) => g.slug)).size).toBe(GIFT_COLLECTIONS.length);
    const slugs = new Set(CATEGORIES.flatMap((c) => [c.slug, ...c.children.map((ch) => `${c.slug}--${ch.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '')}`)]));
    for (const g of [...GIFT_COLLECTIONS, ...NEW_YEAR_COLLECTIONS]) {
      expect(g.description.length, g.slug).toBeLessThanOrEqual(160);
      expect(g.sources.length).toBeGreaterThan(0);
      for (const s of g.sources) if (s.category) expect(slugs.has(s.category), `${g.slug}: ${s.category}`).toBe(true);
    }
  });
  it('campaign banner switches off after Christmas', () => {
    expect(christmasActive(new Date('2026-12-20T00:00:00Z'))).toBe(true);
    expect(christmasActive(new Date('2026-12-27T00:00:00Z'))).toBe(false);
  });
});
