/**
 * Our own products sold in India: the studio plants and terrariums and the 100 g powder jars (owner 24 Dec 2026).
 * Moved here from apps/web/lib/own-products.ts on 25 Dec 2026 so the website and the India checkout (Cashfree, owner 25 Dec:
 * "then lets go with cashfree") read the same prices: the server never takes a price from the browser.
 * Never put a studio, maker or supplier name in a string here: it ends up in the public page scripts.
 */
/** priceInr is the studio shop's own price; buyers see studioPrice(priceInr). */
export interface StudioProduct { id: string; name: string; priceInr: number; kind: 'bonsai' | 'terrarium' | 'succulent'; photo: string }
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
 * India online checkout (Cashfree). Prices shown to the buyer include GST, with one delivery charge per order.
 * The owner (or their CA) sets the GST rates and the delivery charge; until then they are null and nothing can be bought online,
 * because we never guess a tax rate or a delivery cost. Only these own products: never drop-shipped or partner items (Cashfree's
 * terms exclude them). Bulk powders stay on WhatsApp until they have a fixed 10 kg pack price.
 */
export interface IndiaShopSettings {
  /** GST rate as a fraction (0.05 = 5%); null = not set. */
  gstJar: number | null;
  gstPlant: number | null;
  /** True when the studio prices (and so studioPrice) already include GST; then gstPlant only says which rate is inside them. */
  plantPricesIncludeGst: boolean;
  /** One delivery charge in INR for an order anywhere in India; null = not set, 0 = free delivery. */
  deliveryInr: number | null;
}
export const INDIA_SHOP: IndiaShopSettings = { gstJar: null, gstPlant: null, plantPricesIncludeGst: false, deliveryInr: null };

export interface IndiaShopItem { id: string; name: string; kind: 'jar' | 'plant'; priceInr: number; gstRate: number }
const withGst = (net: number, rate: number) => Math.round(net * (1 + rate));

/** Items that can be paid for online, at their final price including GST. Empty until the figures are set. */
export function indiaShopItems(s: IndiaShopSettings = INDIA_SHOP): IndiaShopItem[] {
  if (s.deliveryInr === null || !(s.deliveryInr >= 0)) return [];
  const out: IndiaShopItem[] = [];
  if (s.gstJar !== null && s.gstJar >= 0) for (const j of POWDER_JARS) out.push({ id: j.id, name: `${j.name}, ${j.grams} g jar`, kind: 'jar', priceInr: withGst(j.priceInr, s.gstJar), gstRate: s.gstJar });
  if (s.gstPlant !== null && s.gstPlant >= 0) for (const p of STUDIO_PRODUCTS) {
    const ours = studioPrice(p.priceInr);
    out.push({ id: p.id, name: p.name, kind: 'plant', priceInr: s.plantPricesIncludeGst ? ours : withGst(ours, s.gstPlant), gstRate: s.gstPlant });
  }
  return out;
}

export const INDIA_MAX_QTY = 20;
export interface IndiaCartLine { id: string; quantity: number }
export interface IndiaQuote { lines: { id: string; name: string; quantity: number; unitInr: number; lineInr: number; gstInr: number }[]; itemsInr: number; gstIncludedInr: number; deliveryInr: number; totalInr: number }

/** The order total, from our prices only. Throws on an unknown item, a bad quantity or when online payment isn't set up. */
export function indiaQuote(cart: IndiaCartLine[], s: IndiaShopSettings = INDIA_SHOP): IndiaQuote {
  const items = new Map(indiaShopItems(s).map((i) => [i.id, i]));
  if (!items.size) throw new Error('online payment is not set up yet');
  if (!cart.length || cart.length > 20) throw new Error('empty or too large cart');
  const seen = new Set<string>();
  const lines = cart.map((c) => {
    const it = items.get(c.id);
    if (!it) throw new Error(`not sold online: ${c.id}`);
    if (seen.has(c.id)) throw new Error(`listed twice: ${c.id}`);
    seen.add(c.id);
    if (!Number.isInteger(c.quantity) || c.quantity < 1 || c.quantity > INDIA_MAX_QTY) throw new Error('bad quantity');
    const lineInr = it.priceInr * c.quantity;
    return { id: it.id, name: it.name, quantity: c.quantity, unitInr: it.priceInr, lineInr, gstInr: Math.round((lineInr - lineInr / (1 + it.gstRate)) * 100) / 100 };
  });
  const itemsInr = lines.reduce((a, l) => a + l.lineInr, 0);
  const deliveryInr = s.deliveryInr ?? 0;
  return { lines, itemsInr, gstIncludedInr: Math.round(lines.reduce((a, l) => a + l.gstInr, 0) * 100) / 100, deliveryInr, totalInr: itemsInr + deliveryInr };
}
