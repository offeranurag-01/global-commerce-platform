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
