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
 * 10%, rounded up to the next ₹10; buyers order through WhatsApp (no link to the shop, which shows the lower price).
 */
export const STUDIO_SHOP = { name: 'Petite Forest Studio', city: 'Lucknow', url: 'https://petite-forest-studio.ownmy.shop/c/terrarium', pricesCheckedOn: '24 Dec 2026' };
/** priceInr is the studio shop's own price; buyers see studioPrice(priceInr). */
export interface StudioProduct { id: string; name: string; priceInr: number; kind: 'bonsai' | 'terrarium' | 'succulent'; photo: string }
/** The studio's own product photo (its image host), resized to a 600 px square. */
export const studioPhoto = (photo: string) => `https://res.cloudinary.com/dumfb836q/image/upload/c_fill,w_600,h_600,q_auto,f_auto/${photo}`;
const SHOP = 'https://petite-forest-studio.ownmy.shop/p/';
export const studioLink = (id: string) => `${SHOP}${id}?c=terrarium`; // internal reference only; not shown to buyers
export const STUDIO_MARGIN = 0.10;
/** Our price in INR: the studio's price plus 10%, rounded up to the next ₹10. */
export const studioPrice = (shopPriceInr: number) => Math.ceil(Math.round(shopPriceInr * (1 + STUDIO_MARGIN) * 100) / 1000) * 10;
export const studioOrderText = (p: { name: string; priceInr: number }) => `Hi BuySense, I'd like to order: ${p.name} (₹${studioPrice(p.priceInr).toLocaleString('en-IN')}). Delivery to (city, country): `;
export const STUDIO_PRODUCTS: StudioProduct[] = [
  { id: 'cca555be-83ec-51f3-9a8a-bc2ced047221', name: 'Handcrafted open-top moss wall terrarium', priceInr: 1500, kind: 'terrarium', photo: 'v1797342196/myshop/edjcrtndpkgvdc4a6mtt.jpg' },
  { id: 'a6ae916a-737a-59e9-af7b-3bc98189202b', name: 'Open terrarium', priceInr: 1800, kind: 'terrarium', photo: 'v1797340353/myshop/dsizevui6vvcvh8emucm.jpg' },
  { id: '7d420c02-f7f0-57f3-8533-096d71d26193', name: 'Miniature landscape', priceInr: 1800, kind: 'terrarium', photo: 'v1797340380/myshop/ycjkvuvhvnmtrw45es4c.jpg' },
  { id: '4b7be117-d9bc-5fee-b4da-b990d4a44b6c', name: 'Handcrafted live ficus bonsai terrarium', priceInr: 4500, kind: 'terrarium', photo: 'v1797227583/myshop/wsutrmmlzclit3n2fpv9.jpg' },
  { id: 'e0e97047-55b0-5b35-93f0-4e3d93a7525e', name: 'Handcrafted windswept dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797342176/myshop/flrklydosnhrbns5z5wu.jpg' },
  { id: 'a148aea5-8600-5582-8573-85fd182de3eb', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341764/myshop/q2j5abuuiyaxxr4neoup.jpg' },
  { id: 'a0188937-4b63-570e-900b-006356a933e9', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341744/myshop/buf65f8ie3lmccrtsmmj.jpg' },
  { id: 'e9d176d5-3957-53c6-aa55-7d8a042d8b31', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341724/myshop/dnazakruz5tvnbmlemzn.jpg' },
  { id: 'b57bbcf9-decf-527b-9d7a-5bfafc90c277', name: 'Handcrafted ficus bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341483/myshop/a4x9uzmyq6cg41wxeb8h.jpg' },
  { id: '263aae0d-069c-5dfe-b9df-129c90baa6a7', name: 'Dreamcatcher arch jade bonsai', priceInr: 3500, kind: 'bonsai', photo: 'v1797341009/myshop/faelbhj20jlh0vnzfuhw.jpg' },
  { id: '4559cbb2-f118-5ec9-a677-3980bb1e77c1', name: 'Dwarf jade bonsai', priceInr: 1000, kind: 'bonsai', photo: 'v1797340972/myshop/bg2mxhfqzlvarp1vipnc.jpg' },
  { id: 'f93ae4e2-3774-5d95-aff5-8f394f622947', name: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797340985/myshop/wcppl2ahtayzdorfs0hd.jpg' },
  { id: 'b62b0a5d-5f52-528a-be3c-9df745c259e0', name: 'Variegated agave in ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774796/myshop/ea51vgy8av2nyhy2ujzm.jpg' },
  { id: '13adff5e-bd72-51da-ac2c-011e005947be', name: 'Succulent plant in square ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774784/myshop/bviulyqdepw4rvr71ale.jpg' },
  { id: '47cc5108-878f-57b7-a5dd-77523b32b75b', name: 'Miniature jade plant bonsai with hut pot', priceInr: 1800, kind: 'bonsai', photo: 'v1797422955/myshop/ethprzko7r6c82uoxc5k.jpg' },
  { id: '21d2308e-93b2-5e56-bcd5-98c95b60f6ac', name: 'Succulent in ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774768/myshop/ck1i0jjg0qkfirosfcio.jpg' },
  { id: 'b77d05c9-df65-57ef-966c-a84d577f02c8', name: 'Succulent plant in ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774939/myshop/qys6nc8ovtkwztcs8prr.jpg' },
  { id: '919de478-7943-58b9-a25a-dcd0a5f9dcb8', name: 'Ficus bonsai plant in ceramic pot', priceInr: 1200, kind: 'bonsai', photo: 'v1797869099/myshop/g4mhgozwh3aink0xx4zh.jpg' },
  { id: 'ccbd1f2c-de78-5d36-b553-c6322b994866', name: 'Miniature bonsai plant with rabbit figurine', priceInr: 1500, kind: 'bonsai', photo: 'v1797874662/myshop/n2kdqodzgtc3tmtt42kb.jpg' },
];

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
export interface PowderJar { id: string; name: string; grams: number; priceInr: number; photo: string }
const jar = (id: string, name: string, priceInr: number, grams = 100): PowderJar => ({ id: `powder-${id}`, name, grams, priceInr, photo: `/powders/${id}.jpg` });
export const POWDER_JARS: PowderJar[] = [
  jar('karela', 'Bitter gourd (karela) powder', 68),
  jar('beetroot', 'Beetroot powder', 58),
  jar('amla', 'Amla powder', 76),
  jar('coriander-leaf', 'Coriander leaf (dhaniya) powder', 61),
  jar('raw-banana', 'Raw banana powder', 86),
  jar('turmeric', 'Turmeric (haldi) powder', 92),
  jar('rose', 'Rose powder', 92, 50),
  jar('mint', 'Mint (pudina) powder', 59),
  jar('curry-leaf', 'Curry leaf powder', 55),
  jar('spinach', 'Spinach powder', 56),
];
export const powderPriceText = (p: PowderJar) => `₹${p.priceInr.toLocaleString('en-IN')} plus GST and delivery`;
export const powderOrderText = (p: PowderJar) => `Hi BuySense, I'd like to order: ${p.name}, ${p.grams} g jar (₹${p.priceInr.toLocaleString('en-IN')}). Number of jars and delivery to (city in India, PIN code): `;
