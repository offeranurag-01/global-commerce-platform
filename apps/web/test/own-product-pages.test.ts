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
    // 27 Dec: look-alike plants have names of their own, and their page addresses did not change.
    const plants = pages.filter((p) => p.group === 'plant');
    expect(new Set(plants.map((p) => p.name.toLowerCase())).size).toBe(plants.length);
    expect(plants.filter((p) => /^dwarf jade bonsai/i.test(p.name)).map((p) => p.slug).sort()).toEqual(['dwarf-jade-bonsai-4559cb', 'dwarf-jade-bonsai-a01889', 'dwarf-jade-bonsai-a148ae', 'dwarf-jade-bonsai-e9d176', 'dwarf-jade-bonsai-f93ae4']);
    expect(plants.map((p) => p.slug)).toEqual(expect.arrayContaining(['succulent-in-ceramic-pot-21d230', 'succulent-plant-in-ceramic-pot-b77d05', 'succulent-plant-in-square-ceramic-pot-13adff']));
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
  it('online prices: jars 5% GST and plain plants 0%; terrariums and decorated plants wait; the owner\'s delivery rule', () => {
    const jp = pages.find((p) => p.online?.id === POWDER_JARS[0].id)!;
    const j = POWDER_JARS[0];
    expect(jp.priceLines).toEqual([`₹${Math.round(j.priceInr * 1.05).toLocaleString('en-IN')} per ${j.grams} g jar, GST included`, 'Delivery ₹99 for one item, ₹299 for 2 to 5 items, anywhere in India']);
    expect(powderPriceText(j)).toContain('incl. GST');
    const plain = STUDIO_PRODUCTS.find((p) => p.baseName === 'Dwarf jade bonsai')!;
    expect(pages.find((p) => p.online?.id === plain.id)!.online!.priceInr).toBe(studioPrice(plain.priceInr));
    for (const id of STUDIO_PRODUCTS.filter((p) => p.kind === 'terrarium' || p.kind === 'decor' || /pot|figurine|arch/i.test(p.baseName ?? p.name)).map((p) => p.id)) expect(pages.some((p) => p.online?.id === id)).toBe(false);
    expect(pages.filter((p) => p.group === 'powder').every((p) => !p.online)).toBe(true); // bulk stays on WhatsApp
  });
  it('the candle holder is not described as a plant, and none of the 20 items of 31 Dec is payable online before its GST rate is set', () => {
    const fox = pages.find((p) => p.name === 'Frosted fox candle holder')!;
    expect(fox.kind).toBe('Home decor'); expect(JSON.stringify([fox.uses, fox.faq])).not.toMatch(/plant|handmade/i);
    const added = STUDIO_PRODUCTS.slice(19); expect(added).toHaveLength(20);
    for (const a of added) expect(pages.some((p) => p.online?.id === a.id)).toBe(false);
  });
  it('shows no online price when the figures are unset', () => {
    const saved = { ...INDIA_SHOP };
    Object.assign(INDIA_SHOP, { gstJar: null, gstPlant: null, gstDecorated: null, deliveryJars: null, deliveryPlants: null });
    try { expect(ownProductPages().some((p) => p.online)).toBe(false); } finally { Object.assign(INDIA_SHOP, saved); }
  });
});
