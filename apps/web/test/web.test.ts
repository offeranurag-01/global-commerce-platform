import { describe, it, expect } from 'vitest';
import { TOOLS, toolHref } from '../lib/tools';
import { CALCULATORS, tvSize, acBtu, runningCost, tco, lensFit, parseItems } from '../lib/calc';
import { parseQuery } from '../lib/assistant';
import { LEGAL } from '../lib/legal';

describe('free tools (S13)', () => {
  it('lists exactly 40 tools numbered 1..40', () => {
    expect(TOOLS).toHaveLength(40);
    expect(TOOLS.map((t) => t.n)).toEqual(Array.from({ length: 40 }, (_, i) => i + 1));
  });
  it('every live tool has a working calculator and every calculator produces output', () => {
    for (const t of TOOLS.filter((x) => x.status === 'live' && x.slug !== 'renewal-reminder')) {
      const c = CALCULATORS[t.slug];
      expect(c, t.slug).toBeDefined();
      const rows = c!.compute(Object.fromEntries(c!.fields.map((f) => [f.key, f.default])));
      expect(rows.length, t.slug).toBeGreaterThan(0);
      for (const r of rows) expect(r.value).not.toMatch(/NaN|Infinity/);
    }
  });
  it('calculations are correct', () => {
    expect(tvSize(100, 'in').smpte30).toBeCloseTo(61.48, 1); // 2·100·tan15° ÷ cos(atan(9/16))
    expect(acBtu(200, 'Normal', 2, false).btu).toBe(4000);
    expect(acBtu(200, 'Very sunny', 4, true).btu).toBeCloseTo(4400 + 1200 + 4000);
    expect(runningCost(1000, 1, 10).perYear).toBeCloseTo(3650);
    expect(tco(1000, 50, 30, 4, 200).total).toBe(1120);
    expect(lensFit('Sony E / FE', 'Canon EF / EF-S')).toMatch(/^Adaptable/);
    expect(lensFit('Canon EF / EF-S', 'Sony E / FE')).toMatch(/^Not practical/);
    expect(parseItems('Netflix, 9.99\nSpotify 10')).toEqual([{ name: 'Netflix', amount: 9.99 }, { name: 'Spotify', amount: 10 }]);
  });
});

describe('assistant query parsing (S12)', () => {
  it('extracts budget, currency and intent from the spec examples', () => {
    expect(parseQuery('I need a laptop under $800 for video editing')).toMatchObject({ maxPrice: 800, currency: 'USD', terms: 'laptop video editing' });
    expect(parseQuery('Find a birthday gift for my father under ₹2,000')).toMatchObject({ maxPrice: 2000, currency: 'INR', intent: 'gift' });
    expect(parseQuery('Find me a cheaper alternative to this software').intent).toBe('alternative');
    expect(parseQuery('Compare these five AI tools').intent).toBe('compare');
    expect(parseQuery('Build a gaming computer within my budget').intent).toBe('build');
  });
});

describe('policy pages (S28)', () => {
  it('has all 14 required pages', () => {
    expect(Object.keys(LEGAL).sort()).toEqual(['about', 'advertising-disclosure', 'affiliate-disclosure', 'contact', 'cookies', 'digital-downloads', 'editorial-methodology', 'intellectual-property', 'privacy', 'responsible-ai', 'returns', 'seller-information', 'shipping', 'terms'].sort());
  });
});

import { pcBuildCheck, chargerCheck, ramUpgradeCheck, upgradeAdvice, softwareYearCost } from '../lib/calc';
import { buildIcs } from '../lib/ics';
describe('new tools', () => {
  it('PC build checker catches socket, memory, size, length and PSU problems', () => {
    const good = pcBuildCheck({ cpuSocket: 'AM5', boardSocket: 'AM5', boardRam: 'DDR5', ram: 'DDR5', boardForm: 'ATX', caseMaxForm: 'ATX', cpuW: 120, gpuW: 250, psuW: 750, gpuLen: 300, caseGpuMax: 340 });
    expect(good.issues).toEqual([]); expect(good.recommendedPsu).toBe(650);
    const bad = pcBuildCheck({ cpuSocket: 'AM4', boardSocket: 'AM5', boardRam: 'DDR5', ram: 'DDR4', boardForm: 'ATX', caseMaxForm: 'Micro-ATX', cpuW: 120, gpuW: 450, psuW: 600, gpuLen: 350, caseGpuMax: 320 });
    expect(bad.issues).toHaveLength(5);
  });
  it('compatibility and upgrade advice', () => {
    expect(chargerCheck(30, 65, true, true, 60)).toMatch(/too weak/);
    expect(chargerCheck(65, 65, false, true, 0)).toMatch(/Power Delivery/);
    expect(ramUpgradeCheck('LPDDR', 'DDR5 SO-DIMM', 0, true, 16, 8, 8)).toMatch(/Not upgradeable/);
    expect(upgradeAdvice({ ageYears: 3, ramGb: 8, storage: 'Hard drive (HDD)', use: 'Office & business', ramUpgradeable: true, batteryHealthPct: 0 }).verdict).toMatch(/^Upgrade/);
    expect(softwareYearCost(5, 10, 20, 100)).toEqual({ monthly: 600, annual: 480, firstYear: 580 });
  });
  it('renewal reminders produce a valid calendar with an alarm', () => {
    const ics = buildIcs([{ name: 'Music, Family', renewsOn: '2027-01-15', amount: '€17', daysBefore: 5, repeat: 'yearly' }], new Date('2026-12-13T00:00:00Z'));
    expect(ics).toContain('DTSTART;VALUE=DATE:20270115'); expect(ics).toContain('TRIGGER:-P5D'); expect(ics).toContain('RRULE:FREQ=YEARLY'); expect(ics).toContain('Music\\, Family');
  });
  it('no tool links to a page that does not exist; unbuilt tools say why', () => {
    for (const t of TOOLS) if (t.status === 'awaiting') { expect(toolHref(t)).toBeNull(); expect(t.awaiting).toBeTruthy(); }
    expect(TOOLS.filter((t) => t.status === 'planned')).toEqual([]);
  });
});

import { parseCompareSlugs, compareRows } from '../lib/compare';
describe('product comparison (T1)', () => {
  it('accepts at most four unique valid slugs', () => {
    expect(parseCompareSlugs('a,b,a,BAD!,c,d,e')).toEqual(['a', 'b', 'c', 'd']);
    expect(parseCompareSlugs(undefined)).toEqual([]);
  });
  it('lines up specs and never invents missing values', () => {
    const mk = (slug: string, specs: [string, string][]) => ({ product: { slug, title: slug }, offers: [], specs: specs.map(([key, value]) => ({ key, value, unit: null })) });
    const rows = compareRows([mk('a', [['RAM', '8 GB'], ['Weight', '1.2 kg']]), mk('b', [['RAM', '8 GB']])]);
    expect(rows).toEqual([{ key: 'RAM', values: ['8 GB', '8 GB'], differs: false }, { key: 'Weight', values: ['1.2 kg', null], differs: true }]);
  });
});

describe('quote comparison export (owner item 12)', async () => {
  const { comparisonCsv } = await import('../lib/quote-export');
  const { compareQuotes, normaliseQuote } = await import('@gacp/core');
  it('writes ranked rows with totals and neutralises spreadsheet formulas', () => {
    const res = compareQuotes([
      normaliseQuote({ supplier: '=HYPERLINK("x")', currency: 'USD', unitPrice: 9, quantity: 100, shipping: 200 }, 'Quote 1'),
      normaliseQuote({ supplier: 'Acme, "Best" Ltd', currency: 'USD', unitPrice: 10, quantity: 100, shipping: 50, paymentTerms: '30 days net' }, 'Quote 2'),
    ], {});
    const csv = comparisonCsv(res);
    const lines = csv.split('\r\n');
    expect(lines[0]).toMatch(/^"Rank","Best","Supplier"/);
    expect(lines[1]).toContain('"1","yes","Acme, ""Best"" Ltd","USD","10","100","50"');
    expect(lines[1]).toContain('"1050"');
    expect(lines[2]).toContain(`"'=HYPERLINK(""x"")"`);
    expect(csv).toMatch(/Total = unit price x quantity/);
  });
});

describe('import notice and shipping policy for Singapore and Canada (24 Dec)', () => {
  it('warns Canadian buyers about import taxes on delivery, and nobody else', async () => {
    const { importNotice } = await import('../lib/import-notice');
    expect(importNotice('CA')).toMatch(/GST\/HST.*courier/);
    expect(importNotice('ca')).toBe(importNotice('CA'));
    for (const c of ['US', 'SG', 'GB', null, undefined]) expect(importNotice(c)).toBeNull();
  });
  it('the shipping policy lists Singapore and Canada and the Canadian duties', async () => {
    const { LEGAL } = await import('../lib/legal');
    const body = (LEGAL as Record<string, { body: string[] }>).shipping!.body.join(' ');
    expect(body).toContain('United States, Singapore and Canada');
    expect(body).toMatch(/S\$400/);
    expect(body).toMatch(/Canadian GST\/HST/);
  });
});

import { STUDIO_PRODUCTS, studioPrice, studioOrderText, studioPhoto } from '../lib/own-products';
describe('owner studio shop on /our-products (24 Dec 2026)', () => {
  it('lists the 39 distinct catalogue items with real prices, no duplicate and no studio name (20 added 31 Dec)', () => {
    expect(STUDIO_PRODUCTS).toHaveLength(39);
    expect(new Set(STUDIO_PRODUCTS.map((p) => p.id)).size).toBe(39);
    expect(STUDIO_PRODUCTS.some((p) => p.id.startsWith('2852d2e5'))).toBe(false); // duplicate moss wall terrarium left out
    for (const p of STUDIO_PRODUCTS) {
      expect(p.priceInr).toBeGreaterThanOrEqual(350); expect(p.priceInr).toBeLessThanOrEqual(6000);
      expect(p.name).not.toMatch(/petite|forest|studio/i);
      expect(p.id).toMatch(/^[0-9a-f-]{36}$/);
      expect(studioPhoto(p.photo)).toMatch(/^https:\/\/res\.cloudinary\.com\/dumfb836q\/image\/upload\/c_fill,w_600,h_600,q_auto,f_auto\/v\d+\/myshop\/[a-z0-9]+\.jpg$/);
      expect(studioPrice(p.priceInr)).toBeGreaterThanOrEqual(Math.round(p.priceInr * 120) / 100);
      expect(studioPrice(p.priceInr) - p.priceInr * 1.2).toBeLessThan(10);
    }
    // Owner 31 Dec: shop price plus 20% for new and old items, rounded up to the next ₹10.
    expect([500, 600, 650, 800, 1000, 1350, 1500, 1800, 2800, 3500, 4500, 6000].map(studioPrice)).toEqual([600, 720, 780, 960, 1200, 1620, 1800, 2160, 3360, 4200, 5400, 7200]);
    expect(studioOrderText({ name: 'Dwarf jade bonsai', priceInr: 800 })).toBe("Hi BuySense, I'd like to order: Dwarf jade bonsai (₹960). Delivery to (city, country): ");
  });
});

import { BULK_POWDERS, bulkOrderText, POWDER_JARS, powderOrderText, powderPriceText } from '../lib/own-products';
import { existsSync } from 'node:fs';
import { readFileSync } from 'node:fs';
import { AFFILIATE_RATES, AFFILIATE_TERMS } from '@gacp/core';
import { READY_POSTS } from '../lib/affiliate-posts';
describe('no studio, maker or supplier name in public product text (owner 24 Dec 2026)', () => {
  it('neither the pages nor the affiliate wording name one; the heading is "Our products"', () => {
    const src = (f: string) => readFileSync(new URL(f, import.meta.url), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
    for (const f of ['../app/our-products/page.tsx', '../app/affiliates/page.tsx', '../components/affiliates/AffiliateLinks.tsx', '../lib/own-products.ts'])
      expect(src(f)).not.toMatch(/petite|ownmy\.shop/i);
    for (const f of ['../app/our-products/page.tsx', '../components/affiliates/AffiliateLinks.tsx']) expect(src(f)).toContain('>Our products</h');
    expect(JSON.stringify([AFFILIATE_TERMS, AFFILIATE_RATES])).not.toMatch(/petite/i);
  });
});
describe('ready-made affiliate posts (owner 24 Dec 2026)', () => {
  it('each has the link, the disclosure, files that exist and a place on /our-products that exists; no names, rates or health claims', () => {
    const page = readFileSync(new URL('../app/our-products/page.tsx', import.meta.url), 'utf8');
    for (const p of READY_POSTS) {
      expect(p.text).toContain('{link}'); expect(p.text).toContain('Affiliate link: I may earn a commission');
      expect(p.text).not.toMatch(/petite|nutridry|%|health|cure|immun|christmas|new year/i);
      const id = p.path.split('#')[1]!; expect(page.includes(`id="${id}"`) || POWDER_JARS.some((j) => j.id === id)).toBe(true);
      expect(p.files.length).toBeGreaterThan(0); for (const f of p.files) expect(existsSync(new URL(`../public${f.href}`, import.meta.url))).toBe(true);
    }
  });
});
describe('owner powders on /our-products (24 Dec 2026)', () => {
  it('lists the 25 bulk powders with a whole-rupee price per kg and the 10 kg minimum in the order text', () => {
    expect(BULK_POWDERS).toHaveLength(25);
    expect(new Set(BULK_POWDERS.map((p) => p.id)).size).toBe(25);
    for (const p of BULK_POWDERS) { expect(p.id).toMatch(/^bulk-[a-z0-9-]+$/); expect(Number.isInteger(p.pricePerKg) && p.pricePerKg > 0).toBe(true); }
    expect(bulkOrderText(BULK_POWDERS[3]!)).toMatch(/^Hi BuySense, I'd like to order: Beetroot powder in bulk \(₹\d+ per kg, smallest order 10 kg in total\)/);
  });
  it('lists the 10 jars with a photo, net weight and whole-rupee price each', () => {
    expect(POWDER_JARS).toHaveLength(10);
    expect(new Set(POWDER_JARS.map((p) => p.id)).size).toBe(10);
    for (const p of POWDER_JARS) {
      expect(existsSync(new URL(`../public${p.photo}`, import.meta.url))).toBe(true);
      expect(Number.isInteger(p.priceInr) && p.priceInr > 0).toBe(true);
    }
    expect(powderPriceText(POWDER_JARS[1]!)).toBe('₹61 incl. GST, plus delivery'); // ₹58 + 5% GST (owner, 25 Dec)
    expect(powderOrderText(POWDER_JARS[1]!)).toBe("Hi BuySense, I'd like to order: Beetroot powder, 100 g jar (₹61). Number of jars and delivery to (city in India, PIN code): ");
  });
});
