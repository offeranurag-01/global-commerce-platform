/** Redesign 17 Dec 2026: shopper-facing listing text and search matching. Inputs are real supplier texts from the live catalogue. */
import { describe, it, expect } from 'vitest';
import { cleanTitle, cleanDescription, stripHtml, listingSummary, buildTsQuery, queryWords } from '../src/listing-text.js';

describe('cleanTitle', () => {
  it('drops supplier noise and repeated words, keeps it short', () => {
    const t = cleanTitle('Dropshipping ICONSIGN Lash Lift Kit Lash Lifiting Eyelash Perming Kit Lash Curling Enhancer Eyes Makeup Tools');
    expect(t).not.toMatch(/dropshipping/i);
    expect(t.match(/\bLash\b/g)?.length).toBe(1);
    expect(t.length).toBeLessThanOrEqual(80);
  });
  it('drops notes meant for other resellers, keeps the product words (S14, 25 Dec: real live titles)', () => {
    expect(cleanTitle('2 Wall-mounted Bathroom Shelves, Banned From Amazon')).toBe('2 Wall-mounted Bathroom Shelves');
    expect(cleanTitle('Bathroom Shelf, Banned Platform Amazon')).toBe('Bathroom Shelf');
    expect(cleanTitle('S925 Silver Bracelet Comparable To Natural Diamonds Prohibit Tk Sales')).toBe('S925 Silver Bracelet Comparable To Natural Diamonds');
    expect(cleanTitle('Men Automatic Quartz Watch Top Brand Luxury')).toBe('Men Automatic Quartz Watch');
    expect(cleanTitle('Shelf (Not Allowed On Tiktok) White')).toBe('Shelf White');
    expect(cleanTitle('No Smoking Prohibited Sign For Shops')).toBe('No Smoking Prohibited Sign For Shops');
    expect(cleanTitle('Forbidden Forest Poster')).toBe('Forbidden Forest Poster');
  });
  it('title-cases shouting titles and leaves normal ones alone', () => {
    expect(cleanTitle('WIRELESS BLUETOOTH SPEAKER WATERPROOF')).toBe('Wireless Bluetooth Speaker Waterproof');
    expect(cleanTitle('Power Bank')).toBe('Power Bank');
  });
});

describe('cleanDescription', () => {
  it('removes logistics instructions and raw HTML entities', () => {
    const d = cleanDescription('The carriers that support self-pickup with official logistics waybills are: USPS, FedEx, UPS. &nbsp;official logistics waybill: generating a USPS waybill is charged according to the labeled price. Package size Length (cm): 18');
    expect(JSON.stringify(d)).not.toMatch(/waybill|logistics|&nbsp;/i);
  });
  it('turns "Key: value" text into specification facts', () => {
    const d = cleanDescription('Overview: This cute cup is made of heat-resistant glass. Specification: Capacity: 300ml Weight: about 160g Package Content: 1 * Cat paw cup');
    expect(d.facts).toEqual(expect.arrayContaining([{ key: 'Capacity', value: '300ml' }, { key: 'Weight', value: 'about 160g' }, { key: 'Package content', value: '1 * Cat paw cup' }]));
    expect(d.paragraphs[0]).toMatch(/^This cute cup is made of heat-resistant glass/);
  });
  it('splits sentence-style keys correctly and skips meaningless ones', () => {
    const d = cleanDescription('Product information: Movement type: Quartz Movement brand: Other Thickness: 6mm Dial diameter: 40mm Mirror material: ordinary glass mirror');
    expect(d.facts.map((f) => f.key)).toEqual(['Movement type', 'Thickness', 'Dial diameter', 'Mirror material']);
  });
  it('keeps numbered lists as bullets and drops OEM boilerplate', () => {
    const d = cleanDescription('Lash kit. 1. Suitable For Salon Beauty, Home Use 2. Curling and Nutritious Eyelash. 3. Accept OEM,Welcome to Question!');
    expect(d.bullets).toHaveLength(2);
    expect(JSON.stringify(d)).not.toMatch(/OEM/);
  });
  it('fixes Title Case Sentences without inventing anything', () => {
    // 25 Dec 2026: "High-quality" is now an unproven claim and its sentence is dropped, so the case fix is shown on a plain fact.
    const d = cleanDescription('Made From Wax-coated Materials, This Electronic Candle Is Durable And Bright.');
    expect(d.paragraphs[0]).toBe('Made from Wax-coated materials, this electronic candle is durable and bright.');
    expect(cleanDescription('Made From High-quality Materials, This Electronic Candle Is Durable And Bright.').paragraphs).toEqual([]);
  });
  it('handles empty input and summaries', () => {
    expect(cleanDescription(null)).toEqual({ paragraphs: [], bullets: [], facts: [] });
    expect(listingSummary('<p>Simple <b>lamp</b> for desks.</p>')).toBe('Simple lamp for desks.');
    expect(stripHtml('a<br>b &amp; c')).toBe('a\nb & c');
  });
});

describe('search matching', () => {
  it('singularises words and adds synonyms', () => {
    expect(queryWords('Coffee Mugs for the office')).toEqual(['coffee', 'mug', 'office']);
    expect(buildTsQuery('mugs')).toBe('(mug:* | cup:*)');
    expect(buildTsQuery('wireless earbuds', 'any')).toBe('wireless:* | earbud:* | earphone:* | headphone:*');
  });
  it('only lets letters and digits into the query', () => {
    expect(buildTsQuery("lamp'); DROP TABLE x; --")).toMatch(/^[a-z0-9:*|expect(buildTsQuery("lamp'); DROP TABLE x; --")).toBe('lamp:* & drop:* & table:* & x:*'.replace(' & x:*', ''));() ]+$/);
    expect(buildTsQuery('!!!')).toBe('');
  });
});
