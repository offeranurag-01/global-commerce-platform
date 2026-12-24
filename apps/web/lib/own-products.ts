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
 * (same name and price) is left out as a duplicate. India only.
 */
export const STUDIO_SHOP = { name: 'Petite Forest Studio', city: 'Lucknow', url: 'https://petite-forest-studio.ownmy.shop/c/terrarium', pricesCheckedOn: '24 Dec 2026' };
export interface StudioProduct { id: string; name: string; priceInr: number; kind: 'bonsai' | 'terrarium' | 'succulent' }
const SHOP = 'https://petite-forest-studio.ownmy.shop/p/';
export const studioLink = (id: string) => `${SHOP}${id}?c=terrarium&utm_source=buysense&utm_medium=referral&utm_campaign=our-products`;
export const STUDIO_PRODUCTS: StudioProduct[] = [
  { id: 'cca555be-83ec-51f3-9a8a-bc2ced047221', name: 'Handcrafted open-top moss wall terrarium', priceInr: 1500, kind: 'terrarium' },
  { id: 'a6ae916a-737a-59e9-af7b-3bc98189202b', name: 'Open terrarium', priceInr: 1800, kind: 'terrarium' },
  { id: '7d420c02-f7f0-57f3-8533-096d71d26193', name: 'Miniature landscape', priceInr: 1800, kind: 'terrarium' },
  { id: '4b7be117-d9bc-5fee-b4da-b990d4a44b6c', name: 'Handcrafted live ficus bonsai terrarium', priceInr: 4500, kind: 'terrarium' },
  { id: 'e0e97047-55b0-5b35-93f0-4e3d93a7525e', name: 'Handcrafted windswept dwarf jade bonsai', priceInr: 800, kind: 'bonsai' },
  { id: 'a148aea5-8600-5582-8573-85fd182de3eb', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai' },
  { id: 'a0188937-4b63-570e-900b-006356a933e9', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai' },
  { id: 'e9d176d5-3957-53c6-aa55-7d8a042d8b31', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai' },
  { id: 'b57bbcf9-decf-527b-9d7a-5bfafc90c277', name: 'Handcrafted ficus bonsai', priceInr: 800, kind: 'bonsai' },
  { id: '263aae0d-069c-5dfe-b9df-129c90baa6a7', name: 'Dreamcatcher arch jade bonsai', priceInr: 3500, kind: 'bonsai' },
  { id: '4559cbb2-f118-5ec9-a677-3980bb1e77c1', name: 'Dwarf jade bonsai', priceInr: 1000, kind: 'bonsai' },
  { id: 'f93ae4e2-3774-5d95-aff5-8f394f622947', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai' },
  { id: 'b62b0a5d-5f52-528a-be3c-9df745c259e0', name: 'Variegated agave in ceramic pot', priceInr: 350, kind: 'succulent' },
  { id: '13adff5e-bd72-51da-ac2c-011e005947be', name: 'Succulent plant in square ceramic pot', priceInr: 350, kind: 'succulent' },
  { id: '47cc5108-878f-57b7-a5dd-77523b32b75b', name: 'Miniature jade plant bonsai with hut pot', priceInr: 1800, kind: 'bonsai' },
  { id: '21d2308e-93b2-5e56-bcd5-98c95b60f6ac', name: 'Succulent in ceramic pot', priceInr: 350, kind: 'succulent' },
  { id: 'b77d05c9-df65-57ef-966c-a84d577f02c8', name: 'Succulent plant in ceramic pot', priceInr: 350, kind: 'succulent' },
  { id: '919de478-7943-58b9-a25a-dcd0a5f9dcb8', name: 'Ficus bonsai plant in ceramic pot', priceInr: 1200, kind: 'bonsai' },
  { id: 'ccbd1f2c-de78-5d36-b553-c6322b994866', name: 'Miniature bonsai plant with rabbit figurine', priceInr: 1500, kind: 'bonsai' },
];
