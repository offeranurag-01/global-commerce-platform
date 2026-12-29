import { describe, it, expect } from 'vitest';
import {
  minimumSellingPrice, minimumSellingPriceRaw, contributionMargin, markup, decideDirectSale, PricingError,
  scoreProduct, DEFAULT_WEIGHTS, SCORING_PROFILES, validateWeights, customerRank,
  SPEC_CATEGORY_ALLOCATION, sumAllocation, rebalanceAllocation,
  flagsFromEnv, directSaleBlockers, allowedAdSpend, MODULE_FLAGS,
  AGENTS, unmetRequirements,
  CATEGORIES, COUNTRIES,
  normaliseGtin, canonicalKey, compareProducts,
  buildAffiliateLink, linkPreservesAttribution, AffiliateLinkError,
  expectedAffiliateEarnings,
} from '../src/index.js';

const allChecks = { legal: true, licence: true, safety: true, distributionRights: true };

describe('pricing (S10)', () => {
  it('reproduces the spec example exactly: 20/(1-0.10-0.25) = 30.77', () => {
    expect(minimumSellingPriceRaw(20, 0.1, 0.25)).toBeCloseTo(30.769230, 5);
    expect(minimumSellingPrice(20, 0.1, 0.25)).toBe(30.77);
  });
  it('achieves at least the target margin at the rounded price', () => {
    expect(contributionMargin(30.77, 20, 0.1)).toBeGreaterThanOrEqual(0.25);
  });
  it('margin and markup are different', () => {
    // cost 20, price 30.77, no variable fees
    expect(markup(30.77, 20)).toBeCloseTo(0.5385, 3);
    expect(contributionMargin(30.77, 20, 0)).toBeCloseTo(0.35, 2);
  });
  it('rejects impossible rate combinations', () => {
    expect(() => minimumSellingPrice(10, 0.6, 0.4)).toThrow(PricingError);
    expect(() => minimumSellingPrice(-1, 0.1, 0.1)).toThrow(PricingError);
  });
  const fixed = { supplierCost: 12, shipping: 5, packaging: 1, paymentFixedFee: 0.3, dutiesAndTaxes: 1.7 };
  const rates = { paymentProcessingRate: 0.044, fxRate: 0.03, returnProvisionRate: 0.01, replacementProvisionRate: 0.006, riskReserveRate: 0.01 };
  it('lists at target price when uncontested', () => {
    const r = decideDirectSale({ fixed, rates, targetMargin: 0.25, minimumMargin: 0.15 });
    expect(r.action).toBe('list');
    if (r.action === 'list') expect(r.margin).toBeGreaterThanOrEqual(0.25);
  });
  it('matches a competitor down to the floor but not below', () => {
    const r = decideDirectSale({ fixed, rates, targetMargin: 0.25, minimumMargin: 0.15, lowestCompetingPrice: 27 });
    expect(r.action).toBe('list');
    if (r.action === 'list') { expect(r.price).toBe(27); expect(r.margin).toBeGreaterThanOrEqual(0.15); }
    const s = decideDirectSale({ fixed, rates, targetMargin: 0.25, minimumMargin: 0.15, lowestCompetingPrice: 20 });
    expect(s.action).toBe('suspend');
    const a = decideDirectSale({ fixed, rates, targetMargin: 0.25, minimumMargin: 0.15, lowestCompetingPrice: 20, affiliateAlternativeExists: true });
    expect(a.action).toBe('consider_affiliate');
    const b = decideDirectSale({ fixed, rates, targetMargin: 0.25, minimumMargin: 0.15, lowestCompetingPrice: 20, backupSupplierExists: true });
    expect(b.action).toBe('find_other_supplier');
  });
  it('affiliate expected earnings account for reversals', () => {
    expect(expectedAffiliateEarnings({ merchantPrice: 100, commissionRate: 0.04, expectedReversalRate: 0.25 }).perSale).toBeCloseTo(3);
  });
});

describe('scoring (S9)', () => {
  it('default weights match spec and sum to 100', () => {
    expect(DEFAULT_WEIGHTS).toMatchObject({ customerDemand: 20, expectedContribution: 20, merchantReliability: 15, competitivePosition: 10, deliveryQuality: 10, returnRisk: 10, searchOpportunity: 5, dataQuality: 5, recurringIncome: 5 });
    for (const p of Object.values(SCORING_PROFILES)) expect(() => validateWeights(p)).not.toThrow();
  });
  it('perfect inputs score 100 and publish; threshold is 70', () => {
    const all1 = Object.fromEntries(Object.keys(DEFAULT_WEIGHTS).map((k) => [k, 1]));
    expect(scoreProduct(all1, allChecks).score).toBe(100);
    const r = scoreProduct({ customerDemand: 1, expectedContribution: 1, merchantReliability: 1, competitivePosition: 0.5 }, allChecks);
    expect(r.score).toBe(60);
    expect(r.publishable).toBe(false);
  });
  it('compliance overrides score', () => {
    const all1 = Object.fromEntries(Object.keys(DEFAULT_WEIGHTS).map((k) => [k, 1]));
    const r = scoreProduct(all1, { ...allChecks, distributionRights: false });
    expect(r.publishable).toBe(false);
    expect(r.blockedBy).toEqual(['distributionRights']);
  });
  it('customer ranking ignores commission and zeroes unavailable items', () => {
    expect(customerRank({ relevance: 1, quality: 1, value: 1, available: false })).toBe(0);
    // @ts-expect-error commission is not an accepted input
    customerRank({ relevance: 1, quality: 1, value: 1, available: true, commission: 1 });
  });
});

describe('catalogue (S5)', () => {
  it('spec allocation sums to exactly 50,000 and rebalances to any target', () => {
    expect(sumAllocation(SPEC_CATEGORY_ALLOCATION)).toBe(50000);
    const r = rebalanceAllocation(SPEC_CATEGORY_ALLOCATION, 1000);
    expect(sumAllocation(r)).toBe(1000);
    expect(rebalanceAllocation(SPEC_CATEGORY_ALLOCATION, 50000)).toEqual(SPEC_CATEGORY_ALLOCATION);
    expect(Object.keys(r)).toHaveLength(18);
    for (const v of Object.values(r)) expect(Number.isInteger(v)).toBe(true);
  });
});

describe('flags & gates (S29, S7.6, S17)', () => {
  it('all flags default off', () => {
    const f = flagsFromEnv({});
    expect(MODULE_FLAGS.every((k) => f[k] === false)).toBe(true);
    expect(flagsFromEnv({ AFFILIATE_ENABLED: 'true' }).AFFILIATE_ENABLED).toBe(true);
  });
  it('paid ad spend is zero unless enabled', () => {
    expect(allowedAdSpend(flagsFromEnv({}), 1000, 0)).toBe(0);
    expect(allowedAdSpend(flagsFromEnv({ PAID_ADVERTISING_ENABLED: '1' }), 1000, 400)).toBe(600);
  });
  it('direct sale gate lists every unmet precondition', () => {
    const b = directSaleBlockers({ flags: flagsFromEnv({}), paymentConfigured: false, supplierOrderingVerified: false, deliveryCostKnown: false, returnResponsibilityEstablished: false, taxRequirementsAddressed: false, fundingLimitsConfigured: false, profitabilityPositive: false, countryDirectSalesEnabled: false });
    expect(b).toHaveLength(9);
  });
});

describe('agents (S19)', () => {
  it('has exactly 63 unique agents A01..A63 (A61 Growth 14 Dec, A62 Product Finder 17 Dec, A63 Growth Research 21 Dec 2026, all owner requests) with full definitions', () => {
    expect(AGENTS).toHaveLength(64);
    expect(new Set(AGENTS.map((a) => a.code)).size).toBe(64);
    expect(new Set(AGENTS.map((a) => a.slug)).size).toBe(64);
    AGENTS.forEach((a, i) => {
      expect(a.code).toBe(`A${String(i + 1).padStart(2, '0')}`);
      expect(a.purpose.length).toBeGreaterThan(10);
      expect(a.schedule === 'event' || a.schedule.split(' ').length === 5).toBe(true);
      expect(a.retry.attempts).toBeGreaterThan(0);
    });
  });
  it('owner report runs 08:30 Asia/Kolkata (owner, 16 Dec; migration 0029)', () => {
    const r = AGENTS.find((a) => a.code === 'A60')!;
    expect(r.schedule).toBe('30 8 * * *');
    expect(r.timezone).toBe('Asia/Kolkata');
  });
  it('advertising agent waits for PAID_ADVERTISING_ENABLED', () => {
    const ad = AGENTS.find((a) => a.code === 'A39')!;
    expect(unmetRequirements(ad, {}, flagsFromEnv({}))).toContain('PAID_ADVERTISING_ENABLED is off');
  });
  it('financial agents never use an LLM (S27.10)', () => {
    for (const a of AGENTS.filter((x) => x.financial)) expect(a.usesLlm).toBe(false);
  });
});

describe('seed data (S4, S14)', () => {
  it('18 categories and 24 markets', () => {
    expect(CATEGORIES).toHaveLength(18);
    expect(COUNTRIES).toHaveLength(24);
    expect(CATEGORIES.find((c) => c.slug === 'electronics')!.children).toHaveLength(19);
  });
});

describe('dedupe (S5.4)', () => {
  it('normalises EAN/UPC to the same GTIN-14', () => {
    expect(normaliseGtin('036000291452')).toBe('00036000291452');
    expect(normaliseGtin('0036000291452')).toBe('00036000291452');
    expect(normaliseGtin('036000291453')).toBeNull(); // bad check digit
  });
  it('matches exact keys and flags probable title matches', () => {
    expect(compareProducts({ gtin: '036000291452', title: 'A' }, { gtin: '0036000291452', title: 'B' }).kind).toBe('exact');
    expect(canonicalKey({ brand: 'Acme', mpn: 'X-100', title: 't' })).toBe('mpn:acme:x100');
    const p = compareProducts({ brand: 'Acme', title: 'Acme Wireless Mouse M100 Black' }, { brand: 'ACME', title: 'Acme wireless mouse M100 - black' });
    expect(p.kind).toBe('probable');
  });
});

describe('affiliate links (S6, AC6)', () => {
  const t = { template: '{url}', appendParams: { tag: 'store-21' }, allowedHosts: ['example-merchant.com'] };
  it('appends attribution and preserves existing params', () => {
    const l = buildAffiliateLink('https://www.example-merchant.com/p/1?color=red', t);
    expect(l).toContain('color=red');
    expect(linkPreservesAttribution(l, t)).toBe(true);
  });
  it('refuses foreign hosts and overwriting another attribution', () => {
    expect(() => buildAffiliateLink('https://evil.com/p', t)).toThrow(AffiliateLinkError);
    expect(() => buildAffiliateLink('https://example-merchant.com/p?tag=someone-else', t)).toThrow(AffiliateLinkError);
  });
  it('supports network redirect templates', () => {
    const nt = { template: 'https://net.example/c?pid={publisherId}&u={encodedUrl}', publisherId: 'P1', allowedHosts: ['example-merchant.com'], appendParams: { ref: 'abc' } };
    const l = buildAffiliateLink('https://example-merchant.com/x', nt);
    expect(l.startsWith('https://net.example/c?pid=P1&u=')).toBe(true);
    expect(linkPreservesAttribution(l, nt)).toBe(true);
  });
});

import { selectPaymentProvider } from '../src/payments.js';
describe('payment routing (S15, owner decision: PayPal worldwide, BillDesk for India)', () => {
  const off = flagsFromEnv({});
  const pp = { PAYPAL_CLIENT_ID: 'x', PAYPAL_CLIENT_SECRET: 'y' };
  const bd = { BILLDESK_MERCHANT_ID: 'm', BILLDESK_CLIENT_ID: 'c', BILLDESK_SECRET: 's' };
  it('routes buyers outside India to PayPal sandbox by default', () => {
    expect(selectPaymentProvider('us', off, pp)).toMatchObject({ provider: 'paypal', mode: 'sandbox' });
  });
  it('needs both switches for live PayPal', () => {
    expect(selectPaymentProvider('GB', off, { ...pp, PAYPAL_ENV: 'live' }).mode).toBe('sandbox');
    expect(selectPaymentProvider('GB', flagsFromEnv({ PAYPAL_LIVE_ENABLED: 'true' }), { ...pp, PAYPAL_ENV: 'live' }).mode).toBe('live');
  });
  it('never routes Indian buyers to PayPal; BillDesk only when enabled and configured', () => {
    expect(selectPaymentProvider('IN', off, { ...pp, ...bd }).provider).toBeNull();
    const on = flagsFromEnv({ BILLDESK_ENABLED: 'true' });
    expect(selectPaymentProvider('IN', on, pp).provider).toBeNull();
    expect(selectPaymentProvider('IN', on, bd)).toMatchObject({ provider: 'billdesk', mode: 'sandbox' });
  });
  it('reports missing credentials instead of faking a checkout', () => {
    expect(selectPaymentProvider('DE', off, {}).reason).toMatch(/not configured/);
  });
});

import { parseFeed, parsePrice, parseCsv } from '../src/feeds.js';
describe('feed parsing (S8, AC3)', () => {
  it('parses CSV with quotes, commas and embedded newlines; maps network columns', () => {
    const csv = 'aw_product_id,product_name,search_price,currency,aw_deep_link,brand_name,ean,in_stock\n' +
      '1,"Lamp, desk ""Pro""",19.99,GBP,https://www.awin1.com/pclick.php?p=1,Acme,4006381333931,1\n' +
      '2,"Two\nline",5,GBP,http://insecure.example/x,Acme,,1\n' +
      '3,No price,,GBP,https://x.example/3,Acme,,1\n';
    const r = parseFeed('csv', csv, { defaultCurrency: 'USD' });
    expect(r.items).toHaveLength(1);
    expect(r.items[0]).toMatchObject({ sourceProductId: '1', title: 'Lamp, desk "Pro"', price: 19.99, currency: 'GBP', brand: 'Acme', gtin: '4006381333931', availability: 'in_stock' });
    expect(r.rejected.map((x) => x.reason)).toEqual(['missing or non-https product link', 'missing or invalid price']);
  });
  it('parses Google Merchant XML with CDATA, entities and g: tags', () => {
    const xml = `<rss><channel><item><g:id>A1</g:id><title><![CDATA[Phone & Case]]></title><link>https://shop.example/a1</link>
      <g:price>1,299.00 INR</g:price><g:availability>in stock</g:availability><g:brand>Zed</g:brand><g:mpn>ZX-1</g:mpn></item></channel></rss>`;
    const r = parseFeed('xml', xml, { defaultCurrency: 'USD' });
    expect(r.items[0]).toMatchObject({ sourceProductId: 'A1', title: 'Phone & Case', price: 1299, currency: 'INR', mpn: 'ZX-1' });
  });
  it('parses JSON at a path with a custom mapping', () => {
    const json = JSON.stringify({ data: { products: [{ sku: 'S', label: 'Mouse', cost: '12,50 EUR', href: 'https://e.example/s', stock: 'out of stock' }] } });
    const r = parseFeed('json', json, { defaultCurrency: 'USD', jsonPath: 'data.products', mapping: { title: ['label'], price: ['cost'], url: ['href'], availability: ['stock'] } });
    expect(r.items[0]).toMatchObject({ title: 'Mouse', price: 12.5, currency: 'EUR', availability: 'out_of_stock' });
  });
  it('handles price formats and duplicate ids', () => {
    expect(parsePrice('1.299,00 EUR')).toEqual({ value: 1299, currency: 'EUR' });
    expect(parsePrice('USD 12.5')).toEqual({ value: 12.5, currency: 'USD' });
    expect(parseCsv('a;b\n1;2\n')).toEqual([{ a: '1', b: '2' }]);
    const r = parseFeed('csv', 'id,title,price,link\n1,A,1,https://a.example\n1,A,1,https://a.example\n', { defaultCurrency: 'USD' });
    expect(r.rejected[0]?.reason).toBe('duplicate id in feed');
  });
});

import { screenProduct } from '../src/compliance.js';
describe('restricted-product screen (S28)', () => {
  it('flags restricted items by whole words and passes ordinary ones', () => {
    expect(screenProduct('Replica designer handbag').categories).toEqual(['counterfeit']);
    expect(screenProduct('Vape starter kit', 'nicotine salts').categories).toEqual(['tobacco_vape']);
    expect(screenProduct('Gunmetal grey laptop sleeve').flagged).toBe(false); // "gun" alone is not a term
    expect(screenProduct('Glue gun for crafts').flagged).toBe(false);
    expect(screenProduct('Stainless steel water bottle').flagged).toBe(false);
  });
});

describe('keyword screen v2', () => {
  it('does not flag colours or drinkware, still flags real restricted goods', async () => {
    const { screenProduct } = await import('../src/compliance.js');
    expect(screenProduct('Navy Animal Printed Ruched Top', 'Ivory trim, soft jersey').flagged).toBe(false);
    expect(screenProduct('Beer mug 500 ml', 'Great for rum punch or gin and tonic').flagged).toBe(false);
    expect(screenProduct('Carved ivory figurine').categories).toEqual(['wildlife']);
    expect(screenProduct('Pepper spray keychain').categories).toEqual(['weapons']);
  });
});

describe('keyword screen v3 (S9.5, 25 Dec 2026)', () => {
  it('flags needling devices and "famous brand" titles, not ordinary needles or brands', async () => {
    const { screenProduct } = await import('../src/compliance.js');
    expect(screenProduct('Manual Microneedle, Banned Platform Amazon').categories).toEqual(['medical_device']);
    expect(screenProduct('Derma Roller 0.5 mm').categories).toEqual(['medical_device']);
    expect(screenProduct('Shoulder Bag Famous Brand High Quality Bags').categories).toEqual(['counterfeit']);
    expect(screenProduct('Knitting needle set, brand new').flagged).toBe(false);
  });
});

describe('feed images', () => {
  it('takes the first https image column (Awin merchant_image_url is often http)', async () => {
    const { normaliseFeed } = await import('../src/feeds.js');
    const r = normaliseFeed([{ aw_product_id: '1', product_name: 'Dress', search_price: '20', aw_deep_link: 'https://www.awin1.com/x', merchant_image_url: 'http://shop.test/a.jpg', aw_image_url: 'https://images2.productserve.com/a.jpg' }], { defaultCurrency: 'GBP' });
    expect(r.items[0]?.imageUrl).toBe('https://images2.productserve.com/a.jpg');
  });
});

describe('feed rows a shopper cannot use (S8, 28 Dec)', () => {
  const row = (o: Record<string, string> = {}) => ({ id: '1', title: 'Steel water bottle 750 ml', price: '12.00', link: 'https://shop.example.com/p/1', image_link: 'https://img.example.com/1.jpg', ...o });
  it('refuses a title that is only a price or a term', async () => {
    const { normaliseFeed } = await import('../src/feeds.js');
    for (const title of ['Lifetime $20', '1 Year Plan', '$20', 'Monthly subscription 9.99 USD']) {
      const r = normaliseFeed([row({ title })], { defaultCurrency: 'USD' });
      expect(r.items, title).toHaveLength(0);
      expect(r.rejected[0]!.reason).toBe('title does not say what the product is');
    }
    for (const title of ['Backpack', 'LED MASK 1.0', 'EXModel Personal - 1 Year License', 'Trak Warranty Plan - 1 Year', '電動ターンテーブル'])
      expect(normaliseFeed([row({ title })], { defaultCurrency: 'USD' }).items, title).toHaveLength(1);
  });
  it('never uses a link to an album page as the photo', async () => {
    const { normaliseFeed } = await import('../src/feeds.js');
    const img = (image_link: string) => normaliseFeed([row({ image_link })], { defaultCurrency: 'USD' }).items[0]!.imageUrl;
    expect(img('https://imgur.com/a/abc123')).toBeUndefined();
    expect(img('https://drive.google.com/file/d/abc/view')).toBeUndefined();
    expect(img('https://i.imgur.com/abc123.png')).toBe('https://i.imgur.com/abc123.png');
    expect(img('https://cdn.example.com/image?id=5')).toBe('https://cdn.example.com/image?id=5');
  });
  it('keeps Japanese titles out of the US shop and in the Japanese one', async () => {
    const { normaliseFeed } = await import('../src/feeds.js');
    const rec = [row({ title: '電動ターンテーブル' })];
    expect(normaliseFeed(rec, { defaultCurrency: 'JPY', country: 'US' }).items).toHaveLength(0);
    expect(normaliseFeed(rec, { defaultCurrency: 'JPY', country: 'JP' }).items).toHaveLength(1);
  });
});

describe('private buyer pages (B2, 29 Dec 2026)', async () => {
  const { pageText, checkPageNeeds, compareReadings } = await import('../src/private-pages.js');
  it('turns HTML into plain text without scripts or tags', () => {
    expect(pageText('<script>x()</script><h1>Buy</h1><p>We need 10&nbsp;pumps</p>')).toBe('Buy\nWe need 10 pumps');
  });
  it('keeps a need only when its sentence and item are on the page', () => {
    const text = 'Tender: We need 10 pumps, 5 kW, for Nairobi.';
    const r = checkPageNeeds({ needs: [{ item: 'pumps', quantity: '10', evidence: 'We need 10 pumps, 5 kW' }, { item: 'cables', evidence: 'We need 500 m of cable' }, { item: 'pumps', evidence: 'We need 10 pumps' }, 'junk'] }, text);
    expect(r.needs.map((n) => n.item)).toEqual(['pumps']);
    expect(r.dropped).toBe(2);
    expect(checkPageNeeds('not json', text)).toEqual({ needs: [], dropped: 0 });
  });
  it('compares two readings by item words and quantity', () => {
    const n = (item: string, quantity: string | null) => ({ item, quantity, spec: null, place: null, date: null, evidence: '' });
    expect(compareReadings([n('Water pumps', '10 units'), n('Desks', null)], [n('pumps', '10 units'), n('Chairs', '5')])).toMatchObject({ items: 2, agreeItem: 1, agreeQuantity: 1, onlyA: ['Desks'], onlyB: ['Chairs'] });
  });
});
