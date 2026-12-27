/**
 * Our own products sold in India: the studio plants and terrariums and the 100 g powder jars (owner 24 Dec 2026).
 * Moved here from apps/web/lib/own-products.ts on 25 Dec 2026 so the website and the India checkout (Cashfree, owner 25 Dec:
 * "then lets go with cashfree") read the same prices: the server never takes a price from the browser.
 * Never put a studio, maker or supplier name in a string here: it ends up in the public page scripts.
 */
/** priceInr is the studio shop's own price; buyers see studioPrice(priceInr). */
/**
 * `name` tells look-alike plants apart by what their own photo shows (27 Dec 2026); sizes are not known, so none is given.
 * `baseName` is the earlier name: it keeps the page address and the GST group as they were, so a new name changes neither.
 */
export interface StudioProduct { id: string; name: string; baseName?: string; priceInr: number; kind: 'bonsai' | 'terrarium' | 'succulent'; photo: string }
/** The studio's own product photo (its image host), resized to a 600 px square. */
export const studioPhoto = (photo: string) => `https://res.cloudinary.com/dumfb836q/image/upload/c_fill,w_600,h_600,q_auto,f_auto/${photo}`;
export const STUDIO_MARGIN = 0.10;
/** Our price in INR: the studio's price plus 10%, rounded up to the next ₹10. */
export const studioPrice = (shopPriceInr: number) => Math.ceil(Math.round(shopPriceInr * (1 + STUDIO_MARGIN) * 100) / 1000) * 10;
export const studioOrderText = (p: { id?: string; name: string; priceInr: number }) => {
  const final = p.id ? indiaShopItems().find((i) => i.id === p.id)?.priceInr : undefined;
  return `Hi BuySense, I'd like to order: ${p.name} (₹${(final ?? studioPrice(p.priceInr)).toLocaleString('en-IN')}). Delivery to (city, country): `;
};
export const STUDIO_PRODUCTS: StudioProduct[] = [
  { id: 'cca555be-83ec-51f3-9a8a-bc2ced047221', name: 'Handcrafted open-top moss wall terrarium', priceInr: 1500, kind: 'terrarium', photo: 'v1797342196/myshop/edjcrtndpkgvdc4a6mtt.jpg' },
  { id: 'a6ae916a-737a-59e9-af7b-3bc98189202b', name: 'Open terrarium', priceInr: 1800, kind: 'terrarium', photo: 'v1797340353/myshop/dsizevui6vvcvh8emucm.jpg' },
  { id: '7d420c02-f7f0-57f3-8533-096d71d26193', name: 'Miniature landscape', priceInr: 1800, kind: 'terrarium', photo: 'v1797340380/myshop/ycjkvuvhvnmtrw45es4c.jpg' },
  { id: '4b7be117-d9bc-5fee-b4da-b990d4a44b6c', name: 'Handcrafted live ficus bonsai terrarium', priceInr: 4500, kind: 'terrarium', photo: 'v1797227583/myshop/wsutrmmlzclit3n2fpv9.jpg' },
  { id: 'e0e97047-55b0-5b35-93f0-4e3d93a7525e', name: 'Handcrafted windswept dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797342176/myshop/flrklydosnhrbns5z5wu.jpg' },
  { id: 'a148aea5-8600-5582-8573-85fd182de3eb', name: 'Dwarf jade bonsai, two tiers, terracotta-colour pot', baseName: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341764/myshop/q2j5abuuiyaxxr4neoup.jpg' },
  { id: 'a0188937-4b63-570e-900b-006356a933e9', name: 'Dwarf jade bonsai, wide crown, dark grey pot', baseName: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341744/myshop/buf65f8ie3lmccrtsmmj.jpg' },
  { id: 'e9d176d5-3957-53c6-aa55-7d8a042d8b31', name: 'Dwarf jade bonsai growing on rock', baseName: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341724/myshop/dnazakruz5tvnbmlemzn.jpg' },
  { id: 'b57bbcf9-decf-527b-9d7a-5bfafc90c277', name: 'Handcrafted ficus bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797341483/myshop/a4x9uzmyq6cg41wxeb8h.jpg' },
  { id: '263aae0d-069c-5dfe-b9df-129c90baa6a7', name: 'Dreamcatcher arch jade bonsai', priceInr: 3500, kind: 'bonsai', photo: 'v1797341009/myshop/faelbhj20jlh0vnzfuhw.jpg' },
  { id: '4559cbb2-f118-5ec9-a677-3980bb1e77c1', name: 'Dwarf jade bonsai, flat crown, cream faceted pot', baseName: 'Dwarf jade bonsai', priceInr: 1000, kind: 'bonsai', photo: 'v1797340972/myshop/bg2mxhfqzlvarp1vipnc.jpg' },
  { id: 'f93ae4e2-3774-5d95-aff5-8f394f622947', name: 'Dwarf jade bonsai, long side branch, dark grey pot', baseName: 'Dwarf jade bonsai', priceInr: 800, kind: 'bonsai', photo: 'v1797340985/myshop/wcppl2ahtayzdorfs0hd.jpg' },
  { id: 'b62b0a5d-5f52-528a-be3c-9df745c259e0', name: 'Variegated agave in ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774796/myshop/ea51vgy8av2nyhy2ujzm.jpg' },
  { id: '13adff5e-bd72-51da-ac2c-011e005947be', name: 'Green rosette succulent in dark blue ceramic pot', baseName: 'Succulent plant in square ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774784/myshop/bviulyqdepw4rvr71ale.jpg' },
  { id: '47cc5108-878f-57b7-a5dd-77523b32b75b', name: 'Miniature jade plant bonsai with hut pot', priceInr: 1800, kind: 'bonsai', photo: 'v1797422955/myshop/ethprzko7r6c82uoxc5k.jpg' },
  { id: '21d2308e-93b2-5e56-bcd5-98c95b60f6ac', name: 'Red-edged succulent in dark green ceramic pot', baseName: 'Succulent in ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774768/myshop/ck1i0jjg0qkfirosfcio.jpg' },
  { id: 'b77d05c9-df65-57ef-966c-a84d577f02c8', name: 'Red and green succulent in blue-green ceramic pot', baseName: 'Succulent plant in ceramic pot', priceInr: 350, kind: 'succulent', photo: 'v1797774939/myshop/qys6nc8ovtkwztcs8prr.jpg' },
  { id: '919de478-7943-58b9-a25a-dcd0a5f9dcb8', name: 'Ficus bonsai plant in ceramic pot', priceInr: 1200, kind: 'bonsai', photo: 'v1797869099/myshop/g4mhgozwh3aink0xx4zh.jpg' },
  { id: 'ccbd1f2c-de78-5d36-b553-c6322b994866', name: 'Miniature bonsai plant with rabbit figurine', priceInr: 1500, kind: 'bonsai', photo: 'v1797874662/myshop/n2kdqodzgtc3tmtt42kb.jpg' },
];

/** Powder jars: names and net weights as printed on the labels; price per jar in INR before GST, set by the owner. */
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

/**
 * India online checkout (Cashfree). Prices shown to the buyer include GST.
 * Delivery (owner, 25 Dec 2026: "make 99 per box for single and upto five 299"): Rs 99 for one item, Rs 299 in all for two
 * to five items, anywhere in India. Above five items there is no online payment; the buyer asks on WhatsApp.
 * Plants have their own setting (same figures today) so the owner can change it for heavy plants without touching jars.
 * We never guess a tax rate: items whose GST rate is null are not sold online.
 * Only these own products: never drop-shipped or partner items (Cashfree's terms exclude them). Bulk powders stay on WhatsApp.
 */
/** Delivery by number of items in the order: the first tier the count fits in. */
export interface IndiaDeliveryTiers { tiers: { upToItems: number; inr: number }[] }
export interface IndiaShopSettings {
  /** GST rate as a fraction (0.05 = 5%); null = not set, not sold online. */
  gstJar: number | null;
  /** Plain live plants only (a bonsai or succulent with no decorative pot or figurine). */
  gstPlant: number | null;
  /** Terrariums, and plants sold in a decorative pot or with a figurine: the CA decides the rate. */
  gstDecorated: number | null;
  /** True when the studio prices (and so studioPrice) already include GST. */
  plantPricesIncludeGst: boolean;
  /** Delivery for orders of jars only; null = not set. */
  deliveryJars: IndiaDeliveryTiers | null;
  /** Delivery for any order with a plant in it; null = not set. */
  deliveryPlants: IndiaDeliveryTiers | null;
  /**
   * The seller's 14-digit FSSAI licence or registration number. FSSAI's e-commerce rules: a food listing must show it, and the
   * label details must match the pack. Until it is set, jars can be paid for only in the owner's test, never by shoppers,
   * and they stay out of the Merchant Center feed (25 Dec 2026).
   */
  jarFssai: string | null;
}
const OWNER_DELIVERY: IndiaDeliveryTiers = { tiers: [{ upToItems: 1, inr: 99 }, { upToItems: 5, inr: 299 }] };
/**
 * GST from the owner, 25 Dec 2026 ("gst - correct"): 5% on powder jars, 0% on plain live plants; terrariums and plants in
 * decorative pots wait for the CA. Delivery: the owner's figures above.
 */
export const INDIA_SHOP: IndiaShopSettings = {
  gstJar: 0.05, gstPlant: 0, gstDecorated: null, plantPricesIncludeGst: false, deliveryJars: OWNER_DELIVERY, deliveryPlants: OWNER_DELIVERY, jarFssai: null,
};

/** True once the FSSAI number is set, so jars may be sold to shoppers. */
export const jarsListable = (s: IndiaShopSettings = INDIA_SHOP): boolean => /^\d{14}$/.test((s.jarFssai ?? '').trim());

/** What a shopper can pay for: every item of indiaShopItems, except jars until jarsListable. */
export const indiaShopperItems = (s: IndiaShopSettings = INDIA_SHOP): IndiaShopItem[] => indiaShopItems(s).filter((i) => i.kind !== 'jar' || jarsListable(s));

export type StudioGstGroup = 'plain' | 'decorated';
/** A bonsai or succulent with nothing but the plant is 'plain'; terrariums and anything in a decorative pot or with a figurine are not. */
export const studioGstGroup = (p: StudioProduct): StudioGstGroup =>
  p.kind === 'terrarium' || /\b(pot|figurine|arch|terrarium)\b/i.test(p.baseName ?? p.name) ? 'decorated' : 'plain';

export interface IndiaShopItem { id: string; name: string; kind: 'jar' | 'plant'; priceInr: number; gstRate: number }
const withGst = (net: number, rate: number) => Math.round(net * (1 + rate));
const rateOk = (r: number | null): r is number => r !== null && r >= 0 && r < 1;
const tiersOk = (t: IndiaDeliveryTiers | null): t is IndiaDeliveryTiers =>
  !!t && t.tiers.length > 0 && t.tiers.every((x, i) => Number.isInteger(x.upToItems) && x.upToItems > 0 && x.inr >= 0 && (!i || x.upToItems > t.tiers[i - 1]!.upToItems));

/** Items that can be paid for online, at their final price including GST: GST rate set and a delivery charge set. */
export function indiaShopItems(s: IndiaShopSettings = INDIA_SHOP): IndiaShopItem[] {
  const out: IndiaShopItem[] = [];
  if (rateOk(s.gstJar) && tiersOk(s.deliveryJars)) for (const j of POWDER_JARS) out.push({ id: j.id, name: `${j.name}, ${j.grams} g jar`, kind: 'jar', priceInr: withGst(j.priceInr, s.gstJar), gstRate: s.gstJar });
  if (tiersOk(s.deliveryPlants)) for (const p of STUDIO_PRODUCTS) {
    const rate = studioGstGroup(p) === 'plain' ? s.gstPlant : s.gstDecorated;
    if (!rateOk(rate)) continue;
    const ours = studioPrice(p.priceInr);
    out.push({ id: p.id, name: p.name, kind: 'plant', priceInr: s.plantPricesIncludeGst ? ours : withGst(ours, rate), gstRate: rate });
  }
  return out;
}

/** Most items in one online order; larger orders are quoted on WhatsApp. */
export const indiaMaxItems = (s: IndiaShopSettings = INDIA_SHOP, kind: 'jar' | 'plant' = 'plant'): number => {
  const t = kind === 'jar' ? s.deliveryJars : s.deliveryPlants;
  return tiersOk(t) ? t.tiers[t.tiers.length - 1]!.upToItems : 0;
};

/** Delivery for an order of `count` items (a plant in it uses the plant charge); null when over the online limit or not set. */
export function indiaDeliveryFor(count: number, hasPlant: boolean, s: IndiaShopSettings = INDIA_SHOP): number | null {
  const t = hasPlant ? s.deliveryPlants : s.deliveryJars;
  if (!tiersOk(t) || !(count >= 1)) return null;
  return t.tiers.find((x) => count <= x.upToItems)?.inr ?? null;
}

/** Delivery for one unit of an item, for its product page and the Merchant Center feed; null when not sold online. */
export const indiaSingleDelivery = (id: string, s: IndiaShopSettings = INDIA_SHOP): number | null => {
  const it = indiaShopItems(s).find((i) => i.id === id);
  return it ? indiaDeliveryFor(1, it.kind === 'plant', s) : null;
};

/** The buyer-facing delivery rule in words, e.g. "Delivery ₹99 for one item, ₹299 for 2 to 5 items, anywhere in India". */
export function indiaDeliveryText(kind: 'jar' | 'plant', s: IndiaShopSettings = INDIA_SHOP): string | null {
  const t = kind === 'jar' ? s.deliveryJars : s.deliveryPlants;
  if (!tiersOk(t)) return null;
  const r = (n: number) => `₹${n.toLocaleString('en-IN')}`;
  let from = 1;
  const parts = t.tiers.map((x) => {
    const p = x.upToItems === from ? `${r(x.inr)} for ${from === 1 ? 'one item' : `${from} items`}` : `${r(x.inr)} for ${from} to ${x.upToItems} items`;
    from = x.upToItems + 1;
    return p;
  });
  return `Delivery ${parts.join(', ')}, anywhere in India`;
}

export const INDIA_MAX_QTY = 20;
export interface IndiaCartLine { id: string; quantity: number }
export interface IndiaQuote {
  lines: { id: string; name: string; quantity: number; unitInr: number; lineInr: number; gstInr: number }[];
  itemsInr: number; gstIncludedInr: number; deliveryInr: number; totalInr: number; itemCount: number;
}

/** The order total, from our prices only. Throws on an unknown item, a bad quantity, too many items, or when payment isn't set up. */
export function indiaQuote(cart: IndiaCartLine[], s: IndiaShopSettings = INDIA_SHOP, o: { ownerTest?: boolean } = {}): IndiaQuote {
  const items = new Map((o.ownerTest ? indiaShopItems(s) : indiaShopperItems(s)).map((i) => [i.id, i]));
  if (!items.size) throw new Error('online payment is not set up yet');
  if (!cart.length || cart.length > 20) throw new Error('empty or too large cart');
  const seen = new Set<string>();
  let hasPlant = false;
  const lines = cart.map((c) => {
    const it = items.get(c.id);
    if (!it) throw new Error(`not sold online: ${c.id}`);
    if (seen.has(c.id)) throw new Error(`listed twice: ${c.id}`);
    seen.add(c.id);
    if (!Number.isInteger(c.quantity) || c.quantity < 1 || c.quantity > INDIA_MAX_QTY) throw new Error('bad quantity');
    if (it.kind === 'plant') hasPlant = true;
    const lineInr = it.priceInr * c.quantity;
    return { id: it.id, name: it.name, quantity: c.quantity, unitInr: it.priceInr, lineInr, gstInr: Math.round((lineInr - lineInr / (1 + it.gstRate)) * 100) / 100 };
  });
  const itemCount = lines.reduce((a, l) => a + l.quantity, 0);
  const deliveryInr = indiaDeliveryFor(itemCount, hasPlant, s);
  if (deliveryInr === null) throw new Error(`orders of more than ${indiaMaxItems(s, hasPlant ? 'plant' : 'jar')} items are quoted on WhatsApp; please order there`);
  const itemsInr = lines.reduce((a, l) => a + l.lineInr, 0);
  return { lines, itemsInr, gstIncludedInr: Math.round(lines.reduce((a, l) => a + l.gstInr, 0) * 100) / 100, deliveryInr, totalInr: itemsInr + deliveryInr, itemCount };
}
