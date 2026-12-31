import { describe, it, expect } from 'vitest';
import { listingMeta, RAW_META_PATTERN, verifyArticle, categoriseEnquiry, replyDraft } from '../src/index';

describe('product listing meta (A12)', () => {
  it('uses only stored data, fits search limits and reports gaps', () => {
    const m = listingMeta({ title: 'MX Master 3S Wireless Mouse', brand: 'Logitech', category: 'Mice', description: 'A quiet wireless mouse with an 8K DPI sensor. Works on glass.', specs: [{ key: 'DPI', value: '8000', unit: null }] });
    expect(m.title).toBe('Logitech MX Master 3S Wireless Mouse | BuySense');
    expect(m.title.length).toBeLessThanOrEqual(60);
    expect(m.description).toBe('A quiet wireless mouse with an 8K DPI sensor. Compare current offers and price history.');
    expect(m.missing).toEqual([]);
    const thin = listingMeta({ title: 'x'.repeat(80), brand: null, category: null, description: null, specs: [] });
    expect(thin.title.length).toBeLessThanOrEqual(60); expect(thin.description.length).toBeLessThanOrEqual(155);
    expect(thin.missing).toEqual(['description', 'specifications', 'category']);
  });
});

describe('product listing meta: notes to resellers', () => {
  it('never reach the search title or description', () => {
    const m = listingMeta({ title: '2 Wall-mounted Bathroom Shelves, Banned From Amazon', brand: null, category: null, description: null, specs: [] });
    expect(m.title).toBe('2 Wall-mounted Bathroom Shelves | BuySense');
    expect(m.description).not.toMatch(/banned|amazon/i);
  });
});

describe('product listing meta: raw supplier text (29 Dec)', () => {
  const meta = (title: string, description: string) => listingMeta({ title, brand: null, category: null, description, specs: [] }).description;
  it('never carries HTML codes, headings, unproven claims or size notes', () => {
    const d = meta('Velvet Lapel Casual Suit', '<p>Overview: Unique&nbsp;design,&nbsp;stylish&nbsp;and&nbsp;beautiful.</p><p>Please check the size chart carefully before you buy the item.</p><p>Material: polyester</p>');
    expect(d).toBe('Velvet Lapel Casual Suit. Material: polyester. Compare current offers and price history.');
    expect(new RegExp(RAW_META_PATTERN).test(d)).toBe(false);
  });
  it('keeps a sentence that says what the item is, and two items never share a size note', () => {
    expect(meta('Fascia massager', 'Overview: This cordless massager has four heads and a rechargeable battery. Please contact our customer service.'))
      .toBe('This cordless massager has four heads and a rechargeable battery. Compare current offers and price history.');
    const note = 'As you know, the different computers display colors differently, the color of the actual item may vary slightly.';
    expect(meta('Red dress', note)).not.toBe(meta('Blue dress', note));
  });
  it('the stored-text pattern finds the old raw texts', () => {
    for (const x of ['Overview:…', 'A&nbsp;lamp', 'Introductions: The box', '<b>Lamp</b>']) expect(new RegExp(RAW_META_PATTERN).test(x)).toBe(true);
    expect(new RegExp(RAW_META_PATTERN).test('Desk lamp. Colour: black, Material: steel. Compare current offers and price history.')).toBe(false);
  });
});

describe('content verification (A26)', () => {
  const body = (extra: string) => `${'word '.repeat(320)} ${extra}`;
  it('passes honest, disclosed content and rejects bad claims, prices, missing disclosure and dead products', () => {
    expect(verifyArticle({ title: 'Best mice', body: body('We may earn a commission.'), productIds: ['a'], liveProductIds: new Set(['a']), hasAffiliateOffers: true }).ok).toBe(true);
    const bad = verifyArticle({ title: 'Lowest price guaranteed', body: body('Only $19.99! 100% guaranteed.'), productIds: ['a', 'b'], liveProductIds: new Set(['a']), hasAffiliateOffers: true });
    expect(bad.issues).toEqual(expect.arrayContaining(['missing affiliate disclosure', '1 referenced product(s) not live', 'prohibited claim: absolute guarantee', 'hard-coded price in text (prices change; link to live offers instead)']));
    expect(verifyArticle({ title: 't', body: 'short', productIds: [], liveProductIds: new Set(), hasAffiliateOffers: false }).issues[0]).toMatch(/too short/);
  });
});

describe('support triage (A41)', () => {
  it('categorises and drafts only from policy', () => {
    expect(categoriseEnquiry('Where is my order? No tracking yet')).toBe('order');
    expect(categoriseEnquiry('I want a refund, it arrived broken')).toBe('refund_return');
    expect(categoriseEnquiry('Please delete my data')).toBe('privacy');
    expect(categoriseEnquiry('hello')).toBe('other');
    expect(replyDraft('order', { boughtFromPartner: true, contactEmail: 'x' })).toMatch(/partner stores/);
    expect(replyDraft('order', { boughtFromPartner: false, contactEmail: 'x' })).toBeNull();
    expect(replyDraft('other', { boughtFromPartner: true, contactEmail: 'x' })).toBeNull();
  });
});
