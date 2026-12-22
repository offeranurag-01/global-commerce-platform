/**
 * NAICS 2022 subsector (3-digit) → plain words, so emails and reports name a company's real line of business
 * instead of "NAICS 332710, CA" (owner 22 Dec report review: emails must name what each company does).
 * Manufacturing and wholesale read as products ("your fabricated metal products"); the rest as industries.
 */
const T: Record<string, string> = {
  '111': 'crop farming', '112': 'livestock farming', '113': 'forestry and logging', '114': 'fishing', '115': 'farm support services',
  '211': 'oil and gas', '212': 'mining', '213': 'mining support services', '221': 'utilities',
  '236': 'building construction', '237': 'civil engineering construction', '238': 'specialty construction trades',
  '311': 'food products', '312': 'beverages', '313': 'textile fabrics and yarns', '314': 'textile products', '315': 'apparel', '316': 'leather goods',
  '321': 'wood products', '322': 'paper and packaging products', '323': 'printing', '324': 'petroleum and coal products', '325': 'chemicals',
  '326': 'plastics and rubber products', '327': 'glass, cement and ceramic products', '331': 'primary metals', '332': 'fabricated metal products',
  '333': 'industrial machinery', '334': 'computer and electronic products', '335': 'electrical equipment and appliances', '336': 'transportation equipment',
  '337': 'furniture', '339': 'medical supplies and other manufactured goods',
  '423': 'durable goods', '424': 'non-durable goods', '425': 'wholesale trade brokerage',
  '441': 'motor vehicle and parts retail', '444': 'building materials and garden retail', '445': 'food and beverage retail',
  '449': 'furniture, home and electronics retail', '455': 'general merchandise retail', '456': 'health and personal care retail',
  '457': 'fuel retail', '458': 'clothing and accessories retail', '459': 'sporting goods, hobby and book retail',
  '481': 'air transport', '482': 'rail transport', '483': 'water transport', '484': 'trucking', '485': 'passenger transport', '486': 'pipeline transport',
  '487': 'sightseeing transport', '488': 'transport support services', '491': 'postal services', '492': 'courier and delivery', '493': 'warehousing and storage',
  '512': 'film and sound recording', '513': 'publishing', '516': 'broadcasting', '517': 'telecommunications', '518': 'data processing and hosting', '519': 'information services',
  '522': 'lending', '523': 'investment services', '524': 'insurance', '525': 'funds and trusts',
  '531': 'real estate', '532': 'rental and leasing', '533': 'brand and patent licensing',
  '541': 'professional and technical services', '551': 'holding companies', '561': 'administrative and support services', '562': 'waste management',
  '611': 'education', '621': 'outpatient healthcare', '622': 'hospitals', '623': 'nursing and residential care', '624': 'social services',
  '711': 'performing arts and sports', '712': 'museums and parks', '713': 'recreation and amusement',
  '721': 'hotels and accommodation', '722': 'restaurants and food service',
  '811': 'repair and maintenance', '812': 'personal and laundry services', '813': 'associations and nonprofits',
};
/** "NAICS 332710, CA" (or a bare code) → "fabricated metal products"; null when no code or unknown. */
export function naicsTitle(industry: string | null | undefined): string | null {
  const m = /(?:^|NAICS\s*)(\d{3})\d{0,3}\b/.exec(String(industry ?? '').trim());
  return m ? T[m[1]!] ?? null : null;
}
/** Category/industry labels as people would say them: NAICS codes become words; vague catch-alls dropped when something better exists. */
export function plainCategories(cats: (string | null | undefined)[]): string[] {
  const out: string[] = [];
  for (const c of cats) {
    const s = String(c ?? '').trim(); if (!s) continue;
    const v = /^NAICS\b/i.test(s) ? naicsTitle(s) : s;
    if (v && !out.includes(v)) out.push(v);
  }
  const specific = out.filter((x) => !/^(general manufacturing|explored demand)$/i.test(x));
  return specific.length ? specific : out;
}
