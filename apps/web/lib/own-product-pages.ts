/**
 * One page per own product (owner 24 Dec 2026, 7:39 PM: "we need our own buyer base and supplier base", buyers must find and
 * reach us directly, not through other portals). Each powder, jar and plant gets its own address that search engines can index,
 * with a WhatsApp button and a short "quantity and city" form that posts a normal business request.
 *
 * Only facts we hold are shown: the name, our India price, the smallest order and everyday uses. No maker, studio or supplier
 * name, no commission rate, and no health, medical or organic claim (the texts below say how a powder is used, never what it
 * does for the body). Prices come from own-products.ts, so a price changes in one place.
 */
import { BULK_POWDERS, INDIA_SHOP, indiaDeliveryText, jarsListable, POWDER_JARS, POWDER_MIN_KG, STUDIO_PRODUCTS, bulkOrderText, indiaShopItems, powderOrderText, studioOrderText, studioPhoto, studioPrice, type PowderJar, type StudioProduct } from './own-products';

export type OwnPageGroup = 'powder' | 'jar' | 'plant';
export interface OwnProductPage {
  slug: string; name: string;
  /** The name for the browser title: "Dwarf jade bonsai, design 2" when several plants share one name. */
  titleName: string; group: OwnPageGroup; kind: string;
  /** Shown under the title, e.g. "₹385 per kg in bulk (from 10 kg)". */
  priceLines: string[];
  minOrder: string;
  photo?: string;
  uses: string[];
  faq: { q: string; a: string }[];
  /** WhatsApp texts: the bulk order and, for a powder sold in jars too, the jar order. */
  whatsapp: { label: string; text: string }[];
  /** Product name put in the request form. */
  requestProduct: string;
  /** For structured data: the lowest price we show, in INR, and its unit. */
  offer: { priceInr: number; unit: string };
  /** Set when this item can be paid for online in India (Cashfree): its id and final price, GST included. */
  online?: { id: string; priceInr: number; deliveryText: string };
}

/** Final prices (GST included) once the owner has set the GST rate and the delivery charge for the item; none until then. */
const onlinePrice = (id: string) => {
  const it = indiaShopItems(INDIA_SHOP).find((i) => i.id === id);
  const deliveryText = it ? indiaDeliveryText(it.kind, INDIA_SHOP) : null;
  return it && deliveryText ? { id, priceInr: it.priceInr, deliveryText } : undefined;
};

const slugify = (s: string) => s.toLowerCase().replace(/'/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '');
const inr = (n: number) => `₹${n.toLocaleString('en-IN')}`;

/** Everyday uses, written plainly. Cooking and household uses only, no claims about health. */
const POWDER_USES: Record<string, string[]> = {
  moringa: ['Stirred into soups, dals, smoothies and chutneys', 'Mixed into flour for parathas, breads and baked goods', 'Used by food makers in green powder blends and premixes'],
  'dry-mango': ['Adds a sour note to curries, chaat, chutneys and marinades', 'Used in spice mixes and snack seasonings', 'A dry alternative to tamarind in recipes'],
  'amla-seedless': ['Used in hair packs and face packs at home', 'Added to chutneys, juices and powder blends', 'Used by makers of herbal blends and cosmetics'],
  beetroot: ['Natural colour for cakes, frostings, pasta, rotis and drinks', 'Added to smoothies, soups and dips', 'Used by food makers in colour and vegetable blends'],
  carrot: ['Added to soups, sauces and baby-food style purées at home', 'Colour and flavour for baked goods and pasta', 'Used in vegetable premixes and seasonings'],
  'curry-leaf': ['Seasoning for dals, rice, chutneys and South Indian dishes', 'Used in podi and spice blends', 'Used in hair packs and oils at home'],
  'coriander-leaf': ['Fresh herb flavour for curries, chutneys and snacks when fresh coriander is out of season', 'Used in spice mixes, soups and seasonings', 'Used by snack and namkeen makers'],
  ginger: ['Flavour for tea, curries, baked goods and marinades', 'Used in spice blends and masalas', 'Used by food and beverage makers'],
  garlic: ['Seasoning for curries, sauces, breads, snacks and marinades', 'Used in spice rubs and seasoning blends', 'Used by snack, sauce and ready-meal makers'],
  'green-chilli': ['Heat and fresh chilli flavour for curries, chutneys and snacks', 'Used in seasonings and namkeen', 'Used by food makers in spice blends'],
  'jamun-seed': ['Used in traditional home recipes and powder blends', 'Used by makers of herbal powder blends'],
  'bitter-gourd': ['Used in traditional home recipes and powder blends', 'Added to juices and soups by those who like its bitter taste', 'Used by makers of herbal powder blends'],
  'lemon-sp': ['Sour lemon flavour for drinks, snacks, chaat and seasonings', 'Used in instant drink mixes and namkeen', 'Used by food makers in seasoning blends'],
  mint: ['Flavour for chutneys, raita, drinks, chaas and snacks', 'Used in seasonings and spice blends', 'Used by snack and beverage makers'],
  'neem-leaf': ['Used in hair packs and face packs at home', 'Used by makers of herbal soaps, powders and cosmetics', 'Used in home and garden care'],
  'orange-peel': ['Used in face packs and scrubs at home', 'Citrus flavour for baked goods and drinks', 'Used by cosmetic and soap makers'],
  'raw-banana': ['Used in flatbreads, porridge and baked goods', 'Used to thicken soups and gravies', 'Used by food makers in flour blends'],
  'rose-petal': ['Used in face packs and bath powders at home', 'Flavour and colour for sweets, drinks and desserts', 'Used by cosmetic, soap and sweet makers'],
  'red-onion': ['Onion flavour for curries, soups, sauces and snacks without chopping', 'Used in seasonings and spice blends', 'Used by snack, sauce and ready-meal makers'],
  spinach: ['Green colour and flavour for pasta, rotis, soups and dips', 'Added to smoothies and sauces', 'Used by food makers in vegetable premixes'],
  'tomato-sp': ['Tomato flavour for soups, sauces, gravies and snacks', 'Used in instant soup and seasoning mixes', 'Used by snack and ready-meal makers'],
  'tomato-dehydrated': ['Tomato flavour and colour for soups, gravies and sauces', 'Used in seasonings and premixes', 'Used by snack and ready-meal makers'],
  turmeric: ['Everyday spice for curries, dals, rice and pickles', 'Used in spice blends and masalas', 'Used in face packs at home'],
  'white-onion': ['Mild onion flavour for soups, sauces, dips and snacks', 'Used in seasonings and spice blends', 'Used by snack, sauce and ready-meal makers'],
  'multani-mitti': ['Used in face packs and hair packs at home', 'Used by makers of cosmetics, soaps and bath powders'],
};

/** Jars sold under a bulk powder's page (jar id → bulk id). */
const JAR_OF: Record<string, string> = { 'powder-karela': 'bulk-bitter-gourd', 'powder-beetroot': 'bulk-beetroot', 'powder-amla': 'bulk-amla-seedless',
  'powder-coriander-leaf': 'bulk-coriander-leaf', 'powder-raw-banana': 'bulk-raw-banana', 'powder-turmeric': 'bulk-turmeric', 'powder-rose': 'bulk-rose-petal',
  'powder-mint': 'bulk-mint', 'powder-curry-leaf': 'bulk-curry-leaf', 'powder-spinach': 'bulk-spinach' };

const POWDER_FAQ = (name: string, jar?: PowderJar) => [
  { q: `What is the smallest order for ${name.toLowerCase()}?`, a: `In bulk, ${POWDER_MIN_KG} kg in total, and you can mix powders to reach it.${jar ? ` It is also sold in ${jar.grams} g jars.` : ''}` },
  { q: 'Are GST and delivery included?', a: 'No. Prices are in Indian rupees, and GST and delivery are extra. We confirm the price, stock, tax and delivery cost before you pay.' },
  { q: 'Where do you deliver?', a: 'Anywhere in India. For other countries, tell us the country and quantity and we will tell you what is possible.' },
  { q: 'Can I see the label or a specification first?', a: 'Yes. Ask on WhatsApp or in the form on this page and we send what we have before you order.' },
];

const JAR_FAQ = (j: PowderJar, online?: { priceInr: number; deliveryText: string }) => [
  { q: 'Is GST included?', a: online ? `Yes. ${inr(online.priceInr)} per jar includes GST. ${online.deliveryText}.` : 'No. GST and delivery are extra; we confirm the total before you pay.' },
  { q: 'Can I pay online?', a: 'Where the Buy now button shows, you pay on Cashfree\'s payment page by UPI, card or net banking. You can always order on WhatsApp instead.' },
  { q: 'Where do you deliver?', a: 'Anywhere in India.' },
  { q: `Can I buy ${j.name.toLowerCase()} in bulk?`, a: `Yes, from ${POWDER_MIN_KG} kg in total, any mix of powders. See the bulk page or ask on WhatsApp.` },
];

const PLANT_FAQ = [
  { q: 'Where do you deliver?', a: 'Anywhere in India, and abroad, for example to Nepal. Delivery abroad depends on the destination country\'s rules for importing live plants, so we confirm it before you pay.' },
  { q: 'Is delivery included in the price?', a: 'No. The price is for the plant; we tell you the delivery cost for your city before you pay.' },
  { q: 'Can I order several for gifts or an event?', a: 'Yes. Tell us how many you need and your city, and we reply with what is available.' },
];

const DECOR_FAQ = [
  { q: 'Where do you deliver?', a: 'Anywhere in India. For other countries, tell us the country and we confirm the delivery cost before you pay.' },
  { q: 'Is delivery included in the price?', a: 'No. We tell you the delivery cost for your city before you pay.' },
  PLANT_FAQ[2]!,
];
const KIND_LABEL: Record<StudioProduct['kind'], string> = { succulent: 'Succulent', bonsai: 'Bonsai', terrarium: 'Terrarium', plant: 'House plant', decor: 'Home decor' };

const designName = (p: { id: string; name: string }) => {
  const same = STUDIO_PRODUCTS.filter((x) => x.name === p.name);
  return same.length > 1 ? `${p.name}, design ${same.findIndex((x) => x.id === p.id) + 1}` : p.name;
};

export function ownProductPages(): OwnProductPage[] {
  const jarsByBulk = new Map(POWDER_JARS.map((j) => [JAR_OF[j.id], j] as const));
  const powders: OwnProductPage[] = BULK_POWDERS.map((p) => {
    const key = p.id.replace(/^bulk-/, ''); const jar = jarsByBulk.get(p.id);
    return {
      slug: slugify(p.name), name: p.name, titleName: p.name, group: 'powder', kind: 'Powder',
      priceLines: [`${inr(p.pricePerKg)} per kg in bulk (from ${POWDER_MIN_KG} kg in total, any mix)`, ...(jar ? [`${inr(jar.priceInr)} per ${jar.grams} g jar`] : []), 'GST and delivery extra'],
      minOrder: `${POWDER_MIN_KG} kg in total, any mix of powders${jar ? `, or jars of ${jar.grams} g` : ''}`,
      photo: jar?.photo,
      uses: POWDER_USES[key] ?? [],
      faq: POWDER_FAQ(p.name, jar),
      whatsapp: [{ label: 'Order in bulk on WhatsApp', text: bulkOrderText(p) }, ...(jar ? [{ label: `Order ${jar.grams} g jars on WhatsApp`, text: powderOrderText(jar) }] : [])],
      requestProduct: p.name,
      offer: jar ? { priceInr: jar.priceInr, unit: `${jar.grams} g jar` } : { priceInr: p.pricePerKg, unit: 'kg' },
    };
  });
  const jars: OwnProductPage[] = POWDER_JARS.map((j) => {
    const online = onlinePrice(j.id);
    const key = (JAR_OF[j.id] ?? '').replace(/^bulk-/, '');
    return {
      slug: jarSlug(j), name: `${j.name}, ${j.grams} g jar`, titleName: `${j.name}, ${j.grams} g jar`, group: 'jar', kind: 'Powder jar',
      priceLines: (online ? [`${inr(online.priceInr)} per ${j.grams} g jar, GST included`, online.deliveryText] : [`${inr(j.priceInr)} per ${j.grams} g jar`, 'GST and delivery extra']).concat(jarsListable(INDIA_SHOP) ? [`FSSAI licence no. ${INDIA_SHOP.jarFssai!.trim()}`] : []),
      minOrder: 'One jar',
      photo: j.photo,
      uses: POWDER_USES[key] ?? [],
      faq: JAR_FAQ(j, online),
      whatsapp: [{ label: 'Order on WhatsApp', text: powderOrderText(j) }],
      requestProduct: `${j.name}, ${j.grams} g jar`,
      offer: { priceInr: online?.priceInr ?? j.priceInr, unit: `${j.grams} g jar` },
      ...(online ? { online } : {}),
    };
  });
  const plants: OwnProductPage[] = STUDIO_PRODUCTS.map((p) => { const online = onlinePrice(p.id); return {
    // Several plants shared a name, so the slug carries a short piece of the id to stay unique and stable.
    slug: `${slugify(p.baseName ?? p.name)}-${p.id.slice(0, 6)}`, name: p.name, titleName: designName(p), group: 'plant', kind: KIND_LABEL[p.kind],
    priceLines: online ? [`${inr(online.priceInr)} each, GST included`, online.deliveryText] : [`${inr(studioPrice(p.priceInr))} each`, 'Delivery extra'],
    minOrder: 'One piece',
    photo: studioPhoto(p.photo),
    uses: p.kind === 'decor' ? ['A table piece for a home, café or reception', 'A gift for birthdays, housewarmings, weddings, Diwali and corporate events'] : [p.kind === 'terrarium' ? 'A living table piece for a home, office desk or reception' : 'A small living plant for a desk, shelf or window sill',
      'A gift for birthdays, housewarmings, weddings, Diwali, corporate events and return gifts', 'Handmade in Lucknow; each piece differs a little from the photo'],
    faq: p.kind === 'decor' ? DECOR_FAQ : PLANT_FAQ,
    whatsapp: [{ label: 'Order on WhatsApp', text: studioOrderText(p) }],
    requestProduct: p.name,
    offer: { priceInr: online?.priceInr ?? studioPrice(p.priceInr), unit: 'piece' },
    ...(online ? { online } : {}),
  }; });
  return [...powders, ...jars, ...plants];
}

/** A jar's own page (25 Dec): the jar price comes first, as Google requires for the India feed. */
function jarSlug(j: PowderJar) { return `${slugify(j.name)}-${j.grams}g-jar`; }

export const ownProductPage = (slug: string) => ownProductPages().find((p) => p.slug === slug) ?? null;
/** The page address of a powder (by its bulk id) or a plant (by its id), for links from /our-products. */
export function ownProductHref(id: string): string | null {
  const jar = POWDER_JARS.find((j) => j.id === id);
  if (jar) return `/our-products/${jarSlug(jar)}`;
  const bulk = BULK_POWDERS.find((p) => p.id === id);
  if (bulk) return `/our-products/${slugify(bulk.name)}`;
  const plant = STUDIO_PRODUCTS.find((p) => p.id === id);
  return plant ? `/our-products/${slugify(plant.baseName ?? plant.name)}-${plant.id.slice(0, 6)}` : null;
}
