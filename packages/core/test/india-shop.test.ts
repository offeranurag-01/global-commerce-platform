import { describe, expect, it } from 'vitest';
import { indiaShopperItems, jarsListable, INDIA_SHOP, POWDER_JARS, STUDIO_PRODUCTS, indiaDeliveryFor, indiaDeliveryText, indiaMaxItems, indiaQuote, indiaShopItems, studioGstGroup, studioPrice } from '../src/index.js';

describe('India shop figures (owner, 25 Dec 2026)', () => {
  it('GST: jars 5%, plain live plants 0%, terrariums and decorated plants not sold online', () => {
    const items = indiaShopItems();
    const jar = POWDER_JARS[0]!;
    expect(items.find((i) => i.id === jar.id)!.priceInr).toBe(Math.round(jar.priceInr * 1.05));
    const plain = STUDIO_PRODUCTS.filter((p) => studioGstGroup(p) === 'plain');
    expect(plain.map((p) => p.name).every((n) => /bonsai$/i.test(n))).toBe(true);
    for (const p of plain) expect(items.find((i) => i.id === p.id)!.priceInr).toBe(studioPrice(p.priceInr));
    for (const p of STUDIO_PRODUCTS.filter((x) => studioGstGroup(x) === 'decorated')) expect(items.some((i) => i.id === p.id)).toBe(false);
    expect(STUDIO_PRODUCTS.filter((p) => p.kind === 'terrarium').every((p) => studioGstGroup(p) === 'decorated')).toBe(true);
  });
  it('delivery: Rs 99 for one item, Rs 299 for two to five, WhatsApp above five', () => {
    expect([1, 2, 5].map((n) => indiaDeliveryFor(n, false))).toEqual([99, 299, 299]);
    expect(indiaDeliveryFor(6, true)).toBeNull();
    expect(indiaMaxItems(INDIA_SHOP, 'jar')).toBe(5);
    expect(indiaDeliveryText('plant')).toBe('Delivery ₹99 for one item, ₹299 for 2 to 5 items, anywhere in India');
    const [a, b] = POWDER_JARS;
    const T = { ownerTest: true }; // jars: owner test until the FSSAI number is set
    const q = indiaQuote([{ id: a!.id, quantity: 2 }, { id: b!.id, quantity: 1 }], INDIA_SHOP, T);
    expect(q.itemCount).toBe(3); expect(q.deliveryInr).toBe(299); expect(q.totalInr).toBe(q.itemsInr + 299);
    expect(indiaQuote([{ id: a!.id, quantity: 1 }], INDIA_SHOP, T).deliveryInr).toBe(99);
    expect(() => indiaQuote([{ id: a!.id, quantity: 6 }], INDIA_SHOP, T)).toThrow(/WhatsApp/);
  });
  it('a plant in the order uses the plant charge, which can be set apart from jars', () => {
    const s = { ...INDIA_SHOP, jarFssai: '10000000000001', deliveryPlants: { tiers: [{ upToItems: 1, inr: 149 }, { upToItems: 3, inr: 349 }] } };
    const plant = STUDIO_PRODUCTS.find((p) => studioGstGroup(p) === 'plain')!;
    expect(indiaQuote([{ id: plant.id, quantity: 1 }, { id: POWDER_JARS[0]!.id, quantity: 1 }], s).deliveryInr).toBe(349);
    expect(indiaQuote([{ id: POWDER_JARS[0]!.id, quantity: 1 }], s).deliveryInr).toBe(99);
    expect(() => indiaQuote([{ id: plant.id, quantity: 4 }], s)).toThrow(/more than 3 items/);
  });
  it('nothing is sold without a delivery charge', () => {
    expect(indiaShopItems({ ...INDIA_SHOP, deliveryJars: null, deliveryPlants: null })).toEqual([]);
  });
  it('jars wait for the FSSAI number for shoppers; the owner test may buy them', () => {
    expect(INDIA_SHOP.jarFssai).toBeNull(); expect(jarsListable()).toBe(false);
    expect(indiaShopperItems().some((i) => i.kind === 'jar')).toBe(false);
    expect(indiaShopperItems().some((i) => i.kind === 'plant')).toBe(true);
    const jar = POWDER_JARS[0]!.id;
    expect(() => indiaQuote([{ id: jar, quantity: 1 }])).toThrow(/not sold online/);
    expect(indiaQuote([{ id: jar, quantity: 1 }], INDIA_SHOP, { ownerTest: true }).deliveryInr).toBe(99);
    const s = { ...INDIA_SHOP, jarFssai: '10000000000001' };
    expect(jarsListable(s)).toBe(true); expect(indiaQuote([{ id: jar, quantity: 1 }], s).deliveryInr).toBe(99);
    expect(jarsListable({ ...INDIA_SHOP, jarFssai: '123' })).toBe(false);
  });
});

describe('decorated bonsai from the photo (27 Dec): GST waits for the CA', () => {
  it('the three tagged-pot or on-rock bonsai are not sold online in India', () => {
    const ids = ['e9d176d5-3957-53c6-aa55-7d8a042d8b31', 'b57bbcf9-decf-527b-9d7a-5bfafc90c277', '4559cbb2-f118-5ec9-a677-3980bb1e77c1'];
    for (const id of ids) { expect(studioGstGroup(STUDIO_PRODUCTS.find((p) => p.id === id)!)).toBe('decorated'); expect(indiaShopItems().some((i) => i.id === id)).toBe(false); }
  });
});
