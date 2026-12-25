/**
 * OWNER STANDING RULE (21 Dec 2026, repeated 12:42 UTC): agents search buyers AND suppliers for EVERY trade and item bought
 * and sold anywhere: physical goods, machinery, raw materials, software, AI agents and services. No fixed product list.
 * This list exists only so the agents cover the whole economy in turn: every Harmonized System (HS) section of traded goods,
 * plus software, digital and service trades. Demand topics (real asks) and open exploration run alongside it, and an owner
 * named product is never a limit. Order is interleaved so consecutive turns land in different parts of the economy.
 */
export const TRADE_SECTORS = [
  'industrial machinery and equipment', 'software and SaaS', 'fresh fruit and vegetables', 'chemicals and industrial gases',
  'AI agents, AI tools and automation services', 'iron, steel and metal products', 'textiles, yarn, fabrics and apparel', 'logistics, freight and warehousing services',
  'electrical equipment and electronic components', 'processed food and beverages', 'IT services, web and app development', 'plastics, rubber and polymer products',
  'construction materials and building products', 'medical devices, lab and diagnostic equipment', 'business consulting and professional services', 'paper, pulp, board and printing',
  'vehicles, auto parts and transport equipment', 'pharmaceuticals, APIs and health supplements', 'digital marketing, advertising and content services', 'packaging and packaging materials',
  'computers, IT hardware and telecom equipment', 'minerals, ores, cement and stone', 'contract manufacturing and OEM services', 'furniture, fixtures and lighting',
  'agricultural machinery, seeds, fertilisers and inputs', 'cloud, data and cybersecurity services', 'meat, seafood, dairy and animal products', 'tools, hardware and MRO supplies',
  'solar, renewable energy and power equipment', 'education, training and online courses', 'wood, timber and bamboo products', 'beauty, cosmetics and personal care',
  'testing, inspection and certification services', 'fuels, oils, lubricants and energy products', 'home, kitchen and household goods', 'staffing, outsourcing and BPO services',
  'glass, ceramics and refractories', 'leather, footwear and bags', 'engineering, construction and installation services', 'edible oils, sugar and commodities',
  'measuring, optical and precision instruments', 'toys, games, sports and fitness equipment', 'design, media, video and translation services', 'jewellery, gems and precious metals',
  'aircraft, ships, rail and their parts', 'office supplies and stationery', 'repair, maintenance and facility services', 'herbal, ayurvedic and natural products',
  'pumps, valves, compressors and fluid handling', 'security, safety and fire equipment', 'travel, hospitality and event services', 'robotics, automation and control systems',
  'recycled materials, scrap and waste services', 'consumer electronics and appliances', 'healthcare and clinical services', 'art, crafts, gifts and collectibles',
  // 22 Dec 2026 (owner: "many companies supply fresh vegetables from India… search all products traded all over the world"):
  // HS chapters that had no sector of their own. Interleaved again so food, metals, chemicals and services stay spread out.
  'live animals, livestock, poultry and aquaculture', 'grains, rice, pulses, flour and milled products', 'non-ferrous and minor metals: copper, aluminium, zinc, nickel, tin, lead, tungsten, titanium, cobalt and magnesium',
  'printing, publishing and books', 'plants, cut flowers, bulbs and nursery stock', 'paints, dyes, inks and pigments', 'watches, clocks and musical instruments',
  'coffee, tea, cocoa and spices', 'animal feed, pet food and fodder', 'fertilisers, pesticides and crop protection', 'umbrellas, wigs, zips, buttons, brushes and small accessories',
  'oilseeds, nuts, dried fruit, natural gums, resins and plant extracts', 'photographic, cinema and imaging supplies', 'frozen, dried and canned fruit and vegetables',
  'soaps, waxes, candles, glues, starches, enzymes and matches',
] as const;

/**
 * Left out on purpose (22 Dec 2026), because BuySense cannot lawfully or sensibly broker them: arms and ammunition (HS 93),
 * explosives and fireworks (HS 36 except matches), protected wildlife and its parts (CITES), furskins (HS 43), tobacco (HS 24),
 * narcotics and controlled drugs, radioactive materials, and financial or insurance products (regulated advice).
 */
export const TRADE_SECTORS_EXCLUDED = ['arms and ammunition', 'explosives and fireworks', 'CITES-protected wildlife', 'furskins', 'tobacco',
  'narcotics and controlled drugs', 'radioactive materials', 'financial and insurance products'] as const;

/** Owner 22 Dec 13:46 UTC: "all products and all trades except hazardous, explosives etc". The trade a company is in, when it
 * is on the excluded list; null otherwise. Financial products are excluded as something we source, not banks as buyers of goods. */
const EXCLUDED_RE: [typeof TRADE_SECTORS_EXCLUDED[number], RegExp][] = [
  ['arms and ammunition', /\b(firearms?|ammunition|munitions?|small arms|ordnance|weapons?|rifles?|pistols?|handguns?)\b/i],
  // 23 Dec audit: "OPTIMUS ARMS LLC" (filed as a home and gift retailer) got an India sourcing email. A company NAMED "... Arms" is treated as arms.
  ['arms and ammunition', /\barms,?\s+(llc|inc\.?|co\.?|corp\.?|company|ltd\.?|usa|international|manufacturing)\b|\bguns?\s+(llc|inc|shop|store|co)\b|\b(gunsmith|armou?ry)\b/i],
  ['explosives and fireworks', /\b(explosives?|fireworks?|pyrotechnics?|detonators?|blasting caps?)\b/i],
  ['CITES-protected wildlife', /\b(ivory|rhino horn|endangered species|exotic (animals|pets)|wildlife trad(e|ing))\b/i],
  ['furskins', /\b(furs|furskins?|fur (farm|farming|skins?|trade|garments?))\b/i],
  ['tobacco', /\b(tobacco|cigars?|cigarettes?|e-cigarettes?|vapes?|vaping|nicotine)\b/i],
  ['narcotics and controlled drugs', /\b(narcotics?|cannabis|marijuana|opium|cocaine|controlled substances?|kratom)\b/i],
  ['radioactive materials', /\b(radioactive|uranium|plutonium|nuclear fuel|radioisotopes?)\b/i],
];
/** NAICS 2022 codes of excluded trades (registry records such as SAM.gov carry codes, not words). */
export const EXCLUDED_NAICS: [string, typeof TRADE_SECTORS_EXCLUDED[number]][] = [
  ['332992', 'arms and ammunition'], ['332993', 'arms and ammunition'], ['332994', 'arms and ammunition'], ['336992', 'arms and ammunition'],
  ['325920', 'explosives and fireworks'], ['3122', 'tobacco'], ['424940', 'tobacco'], ['459991', 'tobacco'],
];
export function excludedTrade(text: string | null | undefined): string | null {
  const t = String(text ?? ''); if (!t.trim()) return null;
  for (const m of t.matchAll(/NAICS\s*(\d{4,6})/gi)) { const hit = EXCLUDED_NAICS.find(([c]) => m[1]!.startsWith(c)); if (hit) return hit[1]; }
  return EXCLUDED_RE.find(([, re]) => re.test(t))?.[0] ?? null;
}

/** Who buys a sector, for the buyer search: food goes to importers, wholesalers, retail chains and food service, not only big companies. */
export function tradeSectorBuyers(sector: string): string {
  if (/fruit|vegetable|grain|rice|pulses|flour|food|meat|seafood|dairy|coffee|tea|cocoa|spice|edible oil|sugar|oilseed|nuts|dried/i.test(sector))
    return 'importers, wholesalers, fresh-produce distributors, supermarket and grocery chains, food processors, and food-service, hotel, restaurant and catering groups';
  return 'importers, distributors, wholesalers, manufacturers using them as inputs, retailers or service users';
}

/** The sector for a turn number: cycles through every sector. Pass a count of the turns that actually search a sector
 * (not a clock hour that other turns share), or some sectors can be skipped forever. */
export function tradeSectorFor(turn: number): string { return TRADE_SECTORS[((turn % TRADE_SECTORS.length) + TRADE_SECTORS.length) % TRADE_SECTORS.length]!; }
