import { describe, expect, it } from 'vitest';
import { ownProductHref, ownProductPage, ownProductPages } from '../lib/own-product-pages';
import { BULK_POWDERS, INDIA_SHOP, POWDER_JARS, STUDIO_PRODUCTS, studioPrice, powderPriceText } from '../lib/own-products';

describe('own product pages', () => {
  const pages = ownProductPages();
  it('has one page per bulk powder, per jar and per plant, with unique, clean slugs', () => {
    expect(pages.length).toBe(BULK_POWDERS.length + POWDER_JARS.length + STUDIO_PRODUCTS.length);
    expect(new Set(pages.map((p) => p.slug)).size).toBe(pages.length);
    for (const p of pages) expect(p.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
  });
  it('gives every page its own browser title (S16.5)', () => {
    expect(new Set(pages.map((p) => p.titleName)).size).toBe(pages.length);
    expect(pages.filter((p) => p.name === 'Dwarf jade bonsai').map((p) => p.titleName)[1]).toBe('Dwarf jade bonsai, design 2');
  });
  it('gives every jar its own page with the jar price first, and links every product from /our-products', () => {
    for (const j of POWDER_JARS) {
      const pg = ownProductPage(ownProductHref(j.id)!.split('/').pop()!)!;
      expect(pg.group).toBe('jar'); expect(pg.photo).toBe(j.photo); expect(pg.priceLines[0]).toContain(`per ${j.grams} g jar`); expect(pg.offer.unit).toBe(`${j.grams} g jar`);
    }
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
  it('shows no online price until GST and delivery are set, then GST-included prices and one delivery charge', () => {
    expect(pages.some((p) => p.online)).toBe(false);
    Object.assign(INDIA_SHOP, { gstJar: 0.05, gstPlant: 0.18, plantPricesIncludeGst: false, deliveryInr: 80 }); // synthetic test values
    try {
      const after = ownProductPages();
      const j = POWDER_JARS[0]; const jp = after.find((p) => p.online?.id === j.id)!;
      expect(jp.priceLines).toEqual([`₹${Math.round(j.priceInr * 1.05).toLocaleString('en-IN')} per ${j.grams} g jar, GST included`, 'Delivery ₹80 per order, anywhere in India']);
      expect(powderPriceText(j)).toContain('incl. GST');
      const pl = STUDIO_PRODUCTS[0]; const pp = after.find((p) => p.online?.id === pl.id)!;
      expect(pp.online!.priceInr).toBe(Math.round(studioPrice(pl.priceInr) * 1.18));
      expect(after.filter((p) => p.group === 'powder').every((p) => !p.online)).toBe(true); // bulk stays on WhatsApp
    } finally { Object.assign(INDIA_SHOP, { gstJar: null, gstPlant: null, plantPricesIncludeGst: false, deliveryInr: null }); }
  });
});
