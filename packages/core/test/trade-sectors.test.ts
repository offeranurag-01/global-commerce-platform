import { describe, it, expect } from 'vitest';
import { TRADE_SECTORS, TRADE_SECTORS_EXCLUDED, tradeSectorBuyers, tradeSectorFor } from '../src/index.js';

// Owner 22 Dec 2026: "search all products which is being traded all over world". One word per HS chapter group that the
// rotation must cover (arms, explosives, tobacco, furskins and protected wildlife are left out on purpose).
const HS: [string, RegExp][] = [
  ['01 live animals', /live animals/], ['02-05 meat, fish, dairy, animal products', /meat, seafood, dairy/], ['06 plants and flowers', /cut flowers/],
  ['07 vegetables', /fruit and vegetables/], ['08 fruit and nuts', /nuts, dried fruit/], ['09 coffee, tea, spices', /coffee, tea/],
  ['10-11 cereals and milling', /grains, rice/], ['12-14 oilseeds, gums, plant materials', /oilseeds/], ['15 fats and oils', /edible oils/],
  ['16-22 food and beverages', /processed food and beverages/], ['17 sugar', /sugar/], ['23 animal feed', /animal feed/],
  ['25-26 minerals and ores', /minerals, ores/], ['27 fuels', /fuels/], ['28-29, 38 chemicals', /^chemicals/], ['30 pharmaceuticals', /pharmaceuticals/],
  ['31 fertilisers', /fertilisers/], ['32 paints and dyes', /paints, dyes/], ['33 cosmetics', /cosmetics/], ['34 soaps', /household/],
  ['37 photographic', /photographic/], ['39-40 plastics and rubber', /plastics, rubber/], ['41-42 leather', /leather/], ['44-46 wood', /wood, timber/],
  ['47-48 paper', /paper, pulp/], ['49 printing', /printing, publishing/], ['50-63 textiles and apparel', /textiles/], ['64 footwear', /footwear/],
  ['65-67 headgear, umbrellas, wigs', /umbrellas, wigs/], ['68-70 stone, ceramics, glass', /glass, ceramics/], ['71 jewellery', /jewellery/],
  ['72-73 iron and steel', /iron, steel/], ['74-81 non-ferrous metals', /non-ferrous/], ['82-83 tools', /tools, hardware/], ['84 machinery', /industrial machinery/],
  ['85 electrical', /electrical equipment/], ['86-89 vehicles, aircraft, ships, rail', /aircraft, ships, rail/], ['90 instruments', /precision instruments/],
  ['91-92 watches and music', /watches, clocks/], ['94 furniture', /furniture/], ['95 toys and sport', /toys, games/], ['96 misc manufactured', /zips, buttons/],
  ['97 art', /art, crafts/],
];

describe('TRADE_SECTORS (S10 every trade)', () => {
  it('covers every HS chapter group we can broker, plus services, with no duplicates', () => {
    for (const [ch, re] of HS) expect(TRADE_SECTORS.some((s) => re.test(s)), ch).toBe(true);
    for (const w of [/software/, /AI agents/, /logistics/, /consulting/, /testing, inspection/]) expect(TRADE_SECTORS.some((s) => w.test(s))).toBe(true);
    expect(new Set(TRADE_SECTORS).size).toBe(TRADE_SECTORS.length);
    for (const x of ['arms and ammunition', 'tobacco', 'CITES-protected wildlife']) expect(TRADE_SECTORS_EXCLUDED).toContain(x);
    expect(TRADE_SECTORS.some((s) => /arms|ammunition|tobacco|explosive/i.test(s))).toBe(false);
  });
  it('food sectors look for importers, wholesalers, retail chains and food service', () => {
    expect(tradeSectorBuyers('fresh fruit and vegetables')).toMatch(/wholesalers.*supermarket.*food-service/);
    expect(tradeSectorBuyers('software and SaaS')).not.toMatch(/food/);
    expect(tradeSectorFor(TRADE_SECTORS.length + 2)).toBe(TRADE_SECTORS[2]);
  });
});
