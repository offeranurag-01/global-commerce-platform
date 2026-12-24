import { describe, expect, it } from 'vitest';
import { ownProductHref, ownProductPage, ownProductPages } from '../lib/own-product-pages';
import { BULK_POWDERS, POWDER_JARS, STUDIO_PRODUCTS } from '../lib/own-products';

describe('own product pages', () => {
  const pages = ownProductPages();
  it('has one page per bulk powder and per plant, with unique, clean slugs', () => {
    expect(pages.length).toBe(BULK_POWDERS.length + STUDIO_PRODUCTS.length);
    expect(new Set(pages.map((p) => p.slug)).size).toBe(pages.length);
    for (const p of pages) expect(p.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it('puts every jar on its powder page and links every product from /our-products', () => {
    for (const j of POWDER_JARS) { const h = ownProductHref(j.id); expect(h).toBeTruthy(); expect(ownProductPage(h!.split('/').pop()!)?.photo).toBe(j.photo); }
    for (const x of [...BULK_POWDERS, ...STUDIO_PRODUCTS]) expect(ownProductPage(ownProductHref(x.id)!.split('/').pop()!)).not.toBeNull();
  });
  it('gives every page a price, smallest order, uses, FAQ and a WhatsApp text', () => {
    for (const p of pages) {
      expect(p.priceLines[0]).toMatch(/₹/); expect(p.minOrder).toBeTruthy(); expect(p.uses.length).toBeGreaterThan(0);
      expect(p.faq.length).toBeGreaterThan(2); expect(p.whatsapp[0].text).toBeTruthy(); expect(p.offer.priceInr).toBeGreaterThan(0);
    }
  });
  it('makes no health, medical or organic claims and names no maker or supplier', () => {
    const text = JSON.stringify(pages.map((p) => ({ n: p.name, l: p.priceLines, u: p.uses, f: p.faq, m: p.minOrder }))).toLowerCase();
    for (const w of ['organic', 'cure', 'immun', 'diabet', 'weight loss', 'detox', 'medicin', 'boost', 'heal', 'petite', 'forest studio', 'commission']) expect(text).not.toContain(w);
  });
});
