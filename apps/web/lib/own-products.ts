/**
 * BuySense's own products, sold by the operating company on Amazon.in (owner request 15 Dec 2026: "place these links directly").
 * Only the names and links the owner gave: no price, rating or photo is shown until we have the real ones, so nothing is invented.
 * India only (Amazon.in ships within India). Links carry the owner's Amazon.in Associates tag.
 * To add the 8th listing (bowl terrarium with jade, B0HVP5F7Z1) once Amazon accepts its photo, set live: true.
 */
export const AMAZON_IN_TAG = 'buysense05-21';
export interface OwnProduct { asin: string; name: string; kind: 'bonsai' | 'terrarium'; live: boolean }
export const OWN_PRODUCTS: OwnProduct[] = [
  { asin: 'B0HVP7126W', name: 'Jade bonsai, ceramic pot', kind: 'bonsai', live: true },
  { asin: 'B0HVP1K2XJ', name: 'Jade bonsai, terracotta pot', kind: 'bonsai', live: true },
  { asin: 'B0HVP18W3S', name: 'Jade bonsai on rock', kind: 'bonsai', live: true },
  { asin: 'B0HVP1YW6G', name: 'Ficus bonsai', kind: 'bonsai', live: true },
  { asin: 'B0HVP259K5', name: 'Jar terrarium', kind: 'terrarium', live: true },
  { asin: 'B0HVP61BZV', name: 'Rectangular terrarium', kind: 'terrarium', live: true },
  { asin: 'B0HVP2PTFQ', name: 'Bowl terrarium, rock cliff', kind: 'terrarium', live: true },
  { asin: 'B0HVP5F7Z1', name: 'Bowl terrarium with jade', kind: 'terrarium', live: false },
];
export const liveOwnProducts = () => OWN_PRODUCTS.filter((p) => p.live);
export const amazonInLink = (asin: string) => `https://www.amazon.in/dp/${asin}?tag=${AMAZON_IN_TAG}`;

/**
 * 24 Dec 2026: the owner's own studio shop "Petite Forest Studio" (Lucknow), catalogue https://petite-forest-studio.ownmy.shop/c/terrarium.
 * Names and INR prices exactly as that page showed them on 24 Dec 2026 (names tidied only where the shop cut them off); no stock,
 * delivery or descriptions are stated because the shop page gave none. The second "handcrafted open-top moss wall terrarium"
 * (same name and price) is left out as a duplicate.
 * Owner, 24 Dec: "add 10% our margin", and "we can ship anywhere in India or abroad, Nepal etc". Our price is the shop price plus
 * 10%, rounded up to the next ₹10 (31 Dec 2026: plus 20%, new and old items, and the 20 items the shop had added); buyers order through WhatsApp (no link to the shop, which shows the lower price).
 * Owner, 24 Dec 5:02 PM: "instead of company name just write our products", "same for vegetable powder etc". Never put a studio,
 * maker or supplier name in text a visitor can see or in a string in this file: it is part of the public page scripts.
 */
export { STUDIO_MARGIN, STUDIO_PRODUCTS, studioPhoto, studioPrice, studioOrderText, POWDER_JARS, INDIA_SHOP, indiaShopItems, indiaQuote, indiaDeliveryText, jarsListable } from '@gacp/core';
export type { StudioProduct, PowderJar, IndiaShopItem, IndiaShopSettings } from '@gacp/core';
import { INDIA_SHOP, indiaShopItems, studioPrice, type PowderJar } from '@gacp/core';

/** The final India price (GST included) of a jar or plant once the owner has set GST and delivery; null until then. */
export const indiaFinalPrice = (id: string): number | null => indiaShopItems(INDIA_SHOP).find((i) => i.id === id)?.priceInr ?? null;
const rs = (n: number) => `₹${n.toLocaleString('en-IN')}`;


/**
 * Bulk powders for buyers in India (owner 24 Dec 2026). Final selling prices per kg in INR, set by the owner; delivery and GST are extra.
 * Smallest order 10 kg in total, any mix. Ordered on WhatsApp. How the prices are made up is kept out of this public file.
 */
export const POWDER_MIN_KG = 10;
export interface BulkPowder { id: string; name: string; pricePerKg: number }
export const BULK_POWDERS: BulkPowder[] = ([
  ['moringa', 'Moringa powder', 385],
  ['dry-mango', 'Dry mango (aamchur) powder', 198],
  ['amla-seedless', 'Amla powder, seedless', 506],
  ['beetroot', 'Beetroot powder', 330],
  ['carrot', 'Carrot powder', 407],
  ['curry-leaf', 'Curry leaf powder', 297],
  ['coriander-leaf', 'Coriander leaf (dhaniya) powder', 363],
  ['ginger', 'Ginger powder', 572],
  ['garlic', 'Garlic powder', 275],
  ['green-chilli', 'Green chilli powder', 330],
  ['jamun-seed', 'Jamun seed powder', 220],
  ['bitter-gourd', 'Bitter gourd (karela) powder', 429],
  ['lemon-sp', 'Lemon powder (SP)', 429],
  ['mint', 'Mint (pudina) powder', 341],
  ['neem-leaf', 'Neem leaf powder', 176],
  ['orange-peel', 'Orange peel powder', 198],
  ['raw-banana', 'Raw banana powder', 594],
  ['rose-petal', 'Rose petal powder', 1320],
  ['red-onion', 'Red onion powder', 308],
  ['spinach', 'Spinach powder', 308],
  ['tomato-sp', 'Tomato powder (SP)', 330],
  ['tomato-dehydrated', 'Tomato powder (dehydrated)', 484],
  ['turmeric', 'Turmeric (haldi) powder', 660],
  ['white-onion', 'White onion powder', 341],
  ['multani-mitti', "Multani mitti (fuller's earth)", 83],
] as [string, string, number][]).map(([id, name, pricePerKg]) => ({ id: `bulk-${id}`, name, pricePerKg }));
export const bulkOrderText = (p: BulkPowder) => `Hi BuySense, I'd like to order: ${p.name} in bulk (₹${p.pricePerKg.toLocaleString('en-IN')} per kg, smallest order ${POWDER_MIN_KG} kg in total). Quantity in kg and delivery to (city in India, PIN code): `;

/**
 * Powder jars (owner 24 Dec 2026: photo of the jars, then "yes make it available for affiliates too"). Names and net weights as printed
 * on the labels in the owner's photo. India only, ordered on WhatsApp. Final selling prices per jar in INR, set by the owner; delivery and
 * GST are extra. Never say that we make the powders ourselves.
 */

export const powderPriceText = (p: PowderJar) => { const f = indiaFinalPrice(p.id); return f !== null ? `${rs(f)} incl. GST, plus delivery` : `${rs(p.priceInr)} plus GST and delivery`; };
export const studioPriceText = (p: { id: string; priceInr: number }) => { const f = indiaFinalPrice(p.id); return f !== null ? `${rs(f)} incl. GST, plus delivery` : `${rs(studioPrice(p.priceInr))} plus delivery`; };
export const powderOrderText = (p: PowderJar) => `Hi BuySense, I'd like to order: ${p.name}, ${p.grams} g jar (${rs(indiaFinalPrice(p.id) ?? p.priceInr)}). Number of jars and delivery to (city in India, PIN code): `;
