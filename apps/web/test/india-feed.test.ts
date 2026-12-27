import { describe, expect, it } from 'vitest';
import { INDIA_FEED, indiaFeedItems, parseOnly, withGst } from '../lib/india-feed';
import { STUDIO_PRODUCTS, POWDER_JARS } from '../lib/own-products';

const S = 'https://buysense.online';
const set = { gstJar: 0.05, gstPlant: 0.05, gstDecorated: 0.05, deliveryInr: 99, jarPagesLive: false, jarFssai: '10000000000001' };

describe('India Merchant Center feed (25 Dec 2026)', () => {
  it('reads the owner\'s figures: GST 5% jars, 0% plain plants, Rs 99 delivery for one item; decorated plants wait for the CA', () => {
    expect(INDIA_FEED.gstJar).toBe(0.05); expect(INDIA_FEED.gstPlant).toBe(0); expect(INDIA_FEED.gstDecorated).toBeNull();
    expect(INDIA_FEED.deliveryInr).toBe(99); expect(INDIA_FEED.deliveryJarInr).toBe(99);
    const ids = indiaFeedItems(S, 'all').map((i) => i.id);
    expect(ids.length).toBe(4); // the plain plants (3 decorated ones wait for the CA since 27 Dec); jars wait for the FSSAI number
    expect(INDIA_FEED.jarFssai).toBeNull();
    expect(ids).not.toContain(`in-${STUDIO_PRODUCTS.find((p) => p.kind === 'terrarium')!.id}`);
    expect(indiaFeedItems(S, 'all', { gstJar: null, gstPlant: null, deliveryInr: null, jarPagesLive: true })).toEqual([]);
  });
  it('lists nothing unless items are named, so the first test is 2-3 items', () => {
    expect(parseOnly(undefined)).toEqual([]); expect(parseOnly(' ')).toEqual([]); expect(parseOnly('all')).toBe('all');
    expect(indiaFeedItems(S, [], set)).toEqual([]);
    const two = [`in-${STUDIO_PRODUCTS[0].id}`, `in-${STUDIO_PRODUCTS[1].id}`];
    expect(indiaFeedItems(S, two, set).map((i) => i.id)).toEqual(two);
  });
  it('prices include GST and every item has delivery, an own page, a real photo and no studio name', () => {
    const items = indiaFeedItems(S, 'all', set);
    expect(items.length).toBe(STUDIO_PRODUCTS.length); // jars wait for their own pages
    for (const i of items) {
      expect(i.link).toMatch(/^https:\/\/buysense\.online\/our-products\//); expect(i.image).toMatch(/^https:\/\//); expect(i.deliveryInr).toBe(99);
      expect(JSON.stringify(i).toLowerCase()).not.toMatch(/petite|forest studio|nutridry|commission/);
    }
    expect(withGst(1000, 0.05)).toBe(1050);
  });
  it('adds the jars only once their own pages are live', () => {
    expect(indiaFeedItems(S, 'all', { ...set, jarPagesLive: true }).length).toBe(STUDIO_PRODUCTS.length + POWDER_JARS.length);
  });
});
