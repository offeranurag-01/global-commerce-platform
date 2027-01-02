/**
 * Google Merchant Center feed for our own jars and plants in India (owner, 25 Dec 2026: "at google merchent .. our vegetable powders and
 * terranium products add them", then "lets go with cashfree"). Kept apart from the US feed, so a problem here can't touch the US listings.
 *
 * Google's rules (checked 25 Dec 2026; see /mnt/project-files/marketing/merchant-center/india-own-products-2026-12-25.md):
 * - the shopper must be able to buy on our site, so nothing is listed until India checkout is live (the route checks it);
 * - the price is the price paid, GST included (tax is left out only in the US and Canada);
 * - India needs a delivery cost; the landing page must show the same price and a way to buy.
 *
 * An item is listed only once its GST rate and delivery charge are set in INDIA_SHOP: we never guess a tax rate or a delivery cost.
 * Bulk powders are left out (sold from 10 kg, priced per kg). Jars are left out until each jar has its own page that shows its own
 * price first (JAR_PAGES_LIVE); today a jar sits on its powder page under the bulk price, and Google would see a different price.
 * Photos are the real ones already on the site. No maker, studio or supplier name goes in the feed.
 */
import { indiaSingleDelivery, jarsListable, studioGstGroup } from '@gacp/core';
import { INDIA_SHOP, POWDER_JARS, STUDIO_PRODUCTS, studioPhoto, studioPrice } from './own-products';
import { ownProductHref } from './own-product-pages';

export interface IndiaFeedSettings {
  /** GST rate as a fraction (0.05 = 5%), from the owner or the CA. null = not set, item not listed. */
  gstJar: number | null;
  gstPlant: number | null;
  /** Terrariums and plants in a decorative pot or with a figurine (the CA decides). null = not listed. */
  gstDecorated?: number | null;
  /** Delivery in INR for one item anywhere in India (owner: Rs 99 for one), shown on the pages too. null = not set. */
  deliveryInr: number | null;
  /** The same for one jar, if it differs; null = use deliveryInr. */
  deliveryJarInr?: number | null;
  /** The FSSAI number shown on the jar pages; null = jars not listed. */
  jarFssai?: string | null;
  /** True once every jar has its own page showing the jar price (BUILD). */
  jarPagesLive: boolean;
  /** True when the plant prices already include GST (then the price is not raised again). */
  plantPricesIncludeGst?: boolean;
}

/**
 * The figures live in one place, INDIA_SHOP in packages/core own-products-in.ts, which the checkout uses too (25 Dec), so the
 * feed, the product pages and Cashfree always show the same price. Jars have had their own pages since 25 Dec (BUILD).
 */
export const INDIA_FEED: IndiaFeedSettings = {
  get gstJar() { return INDIA_SHOP.gstJar; }, get gstPlant() { return INDIA_SHOP.gstPlant; }, get gstDecorated() { return INDIA_SHOP.gstDecorated; },
  get deliveryInr() { return indiaSingleDelivery(STUDIO_PRODUCTS.find((p) => studioGstGroup(p) === 'plain')!.id); },
  get jarFssai() { return jarsListable(INDIA_SHOP) ? INDIA_SHOP.jarFssai : null; },
  get deliveryJarInr() { return indiaSingleDelivery(POWDER_JARS[0]!.id); },
  get plantPricesIncludeGst() { return INDIA_SHOP.plantPricesIncludeGst; }, jarPagesLive: true,
};

export interface IndiaFeedItem { id: string; title: string; description: string; link: string; image: string; priceInr: number; deliveryInr: number; category: string }

/** Price including GST, rounded to the rupee. */
export const withGst = (net: number, rate: number) => Math.round(net * (1 + rate));

/**
 * The items that may be listed. `only` limits the list to these ids (the first test of 2-3 items); 'all' or no list
 * means every eligible item. A list that is not 'all' and is empty gives nothing.
 */
export function indiaFeedItems(site: string, only: string[] | 'all', s: IndiaFeedSettings = INDIA_FEED): IndiaFeedItem[] {
  if (s.deliveryInr === null || s.deliveryInr < 0) return [];
  const items: IndiaFeedItem[] = [];
  for (const p of STUDIO_PRODUCTS) {
    const rate = studioGstGroup(p) === 'plain' ? s.gstPlant : (s.gstDecorated ?? null);
    const href = ownProductHref(p.id);
    if (rate === null || !href) continue;
    items.push({ id: `in-${p.id}`, title: p.name, description: `${p.name}.${p.kind === 'decor' ? ' Sent' : ` A live ${p.kind === 'terrarium' ? 'plant terrarium' : p.kind}, sent`} within India. Order on BuySense.`,
      link: `${site}${href}`, image: studioPhoto(p.photo), priceInr: s.plantPricesIncludeGst ? studioPrice(p.priceInr) : withGst(studioPrice(p.priceInr), rate), deliveryInr: s.deliveryInr,
      category: p.kind === 'decor' ? 'Home & Garden > Decor' : 'Home & Garden > Plants' });
  }
  const jarDelivery = s.deliveryJarInr === undefined ? s.deliveryInr : s.deliveryJarInr;
  // FSSAI: a food listing must show the seller's licence number, so jars wait for it (INDIA_SHOP.jarFssai).
  if (s.gstJar !== null && s.jarPagesLive && jarDelivery !== null && (s.jarFssai ?? null) !== null) for (const j of POWDER_JARS) {
    const href = ownProductHref(j.id);
    if (!href) continue;
    items.push({ id: `in-${j.id}`, title: `${j.name}, ${j.grams} g jar`, description: `${j.name} in a ${j.grams} g jar, for cooking and home use. Sent within India.`,
      link: `${site}${href}`, image: `${site}${j.photo}`, priceInr: withGst(j.priceInr, s.gstJar), deliveryInr: jarDelivery,
      category: 'Food, Beverages & Tobacco > Food Items' });
  }
  if (only === 'all') return items;
  return items.filter((i) => only.includes(i.id));
}

/** MERCHANT_IN_FEED_ITEMS: unset or empty = nothing, "all" = everything eligible, else a comma list of feed ids. */
export function parseOnly(v: string | undefined): string[] | 'all' {
  const t = (v ?? '').trim();
  if (t === 'all') return 'all';
  return t ? t.split(',').map((x) => x.trim()).filter(Boolean) : [];
}
