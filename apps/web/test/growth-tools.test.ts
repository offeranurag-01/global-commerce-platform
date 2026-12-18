import { describe, it, expect, beforeAll } from 'vitest';
import { readFileSync, existsSync } from 'node:fs';
import { execFileSync } from 'node:child_process';
import path from 'node:path';

const root = path.resolve(__dirname, '../../..');
type Lib = { matchScore(q: string, t: string): number; countryFor(h: string): string | null; knownStore(h: string): boolean; looksLikeProduct(ld: unknown, meta: Record<string, unknown>): boolean; searchQuery(t: string, b?: string | null): string; parsePrice(t: string): number | null; currencyFor(t: string, c: string | null): string; productFromJsonLd(b: string[]): { title: string; brand: string | null; price: number | null; currency: string | null } | null };
let L: Lib;
beforeAll(async () => { await import(path.join(root, 'extension/lib.js')); L = (globalThis as unknown as { BuySenseLib: Lib }).BuySenseLib; });

describe('browser extension helpers (owner 18 Dec item 5)', () => {
  it('maps store hosts to countries', () => {
    expect(L.countryFor('www.amazon.in')).toBe('IN'); expect(L.countryFor('www.walmart.com')).toBe('US'); expect(L.countryFor('example.com')).toBeNull();
    expect(L.countryFor('shop.example.co.uk')).toBe('GB'); expect(L.countryFor('www.myshop.in')).toBe('IN'); expect(L.countryFor('store.com.au')).toBe('AU');
  });
  it('only counts close matches as a comparison', () => {
    expect(L.matchScore('Sony WH-1000XM5 Wireless Headphones', 'Sony WH-1000XM5 wireless noise cancelling headphones')).toBe(1);
    expect(L.matchScore('Sony WH-1000XM5 Wireless Headphones', 'Sony Bravia 55 inch TV')).toBeLessThan(0.6);
  });
  it('works on any website, but only acts on pages marked up as products (owner 18 Dec)', () => {
    expect(L.knownStore('www.amazon.com')).toBe(true); expect(L.knownStore('anyshop.com')).toBe(false);
    expect(L.looksLikeProduct({ title: 'Lamp' }, {})).toBe(true);
    expect(L.looksLikeProduct(null, { ogType: 'product' })).toBe(true);
    expect(L.looksLikeProduct(null, { priceAmount: '19.99' })).toBe(true);
    expect(L.looksLikeProduct(null, { ogType: 'article' })).toBe(false);
  });
  it('shortens store titles to a search query, brand first', () => {
    const q = L.searchQuery('Sony WH-1000XM5 Wireless Noise Canceling Headphones (Black) with Alexa Built-in, 30 Hour Battery', 'Sony');
    expect(q.startsWith('Sony WH-1000XM5')).toBe(true); expect(q).not.toContain('Black'); expect(q.split(' ').length).toBeLessThanOrEqual(8);
  });
  it('parses displayed prices in several formats', () => {
    expect(L.parsePrice('$1,299.99')).toBe(1299.99); expect(L.parsePrice('₹ 1,24,999')).toBe(124999); expect(L.parsePrice('1.299,00 €')).toBe(1299); expect(L.parsePrice('n/a')).toBeNull();
    expect(L.currencyFor('₹ 499', 'IN')).toBe('INR'); expect(L.currencyFor('£5', 'GB')).toBe('GBP');
  });
  it('reads schema.org Product from JSON-LD, including @graph', () => {
    const p = L.productFromJsonLd(['not json', JSON.stringify({ '@graph': [{ '@type': 'WebPage' }, { '@type': 'Product', name: 'Desk lamp', brand: { name: 'Lumi' }, offers: { price: '24.50', priceCurrency: 'usd' } }] })]);
    expect(p).toEqual({ title: 'Desk lamp', brand: 'Lumi', price: 24.5, currency: 'USD' });
  });
  it('only talks to buysense.online and never asks for tabs/history/cookies permissions', () => {
    const m = JSON.parse(readFileSync(path.join(root, 'extension/manifest.json'), 'utf8'));
    expect(m.manifest_version).toBe(3); expect(m.host_permissions).toEqual(['https://buysense.online/*']); expect(m.permissions).toEqual(['storage', 'activeTab']);
    expect(m.content_scripts[0].matches).toEqual(['https://*/*', 'http://*/*']); expect(m.content_scripts[0].exclude_matches).toContain('https://buysense.online/*');
  });
  it('fits Chrome Web Store manifest limits (name 75, short_name 12, description 132 chars)', () => {
    const m = JSON.parse(readFileSync(path.join(root, 'extension/manifest.json'), 'utf8'));
    expect(m.name.length).toBeLessThanOrEqual(75); expect(m.short_name.length).toBeLessThanOrEqual(12); expect(m.description.length).toBeLessThanOrEqual(132);
  });
  it('the downloadable zip holds the current manifest version', () => {
    const zip = path.join(root, 'apps/web/public/downloads/buysense-extension.zip');
    expect(existsSync(zip)).toBe(true);
    const inZip = JSON.parse(execFileSync('unzip', ['-p', zip, 'manifest.json'], { encoding: 'utf8' }));
    expect(inZip.version).toBe(JSON.parse(readFileSync(path.join(root, 'extension/manifest.json'), 'utf8')).version);
  });
});

describe('widgets and integrations (items 6, 7)', () => {
  it('widget loader only builds iframes under /embed and checks the message origin', () => {
    const js = readFileSync(path.join(root, 'apps/web/public/widget.js'), 'utf8');
    expect(js).toContain("'/embed/"); expect(js).toContain('e.origin !== BASE'); expect(js).not.toMatch(/document\.cookie|localStorage/);
  });
  it('only /embed pages may be framed', async () => {
    const cfg = (await import('../next.config.mjs')).default as { headers(): Promise<{ source: string; headers: { key: string; value: string }[] }[]> };
    const rules = await cfg.headers();
    const deny = rules.find((r) => r.headers.some((h) => h.key === 'X-Frame-Options'))!;
    const re = new RegExp(`^${deny.source.replace('/((?!', '/(?!').replace(').*)', ').*')}$`);
    expect(re.test('/p/some-product')).toBe(true); expect(re.test('/checkout')).toBe(true); expect(re.test('/embed/price/x')).toBe(false); expect(re.test('/embedded')).toBe(true);
  });
  it('OpenAPI file lists the watch and RFQ endpoints', () => {
    const d = JSON.parse(readFileSync(path.join(root, 'apps/web/public/openapi.json'), 'utf8'));
    expect(Object.keys(d.paths)).toEqual(expect.arrayContaining(['/v1/products', '/v1/rfqs', '/v1/watches']));
  });
  it('n8n templates are valid workflows that read the key from the environment', () => {
    for (const f of ['daily-price-check', 'rfq-from-webhook', 'compare-quotes']) {
      const w = JSON.parse(readFileSync(path.join(root, `apps/web/public/integrations/n8n/${f}.json`), 'utf8'));
      expect(w.nodes.length).toBeGreaterThan(1); expect(JSON.stringify(w)).toContain('$env.BUYSENSE_API_KEY'); expect(JSON.stringify(w)).not.toMatch(/bsk_|sk-[A-Za-z0-9]{10}/);
    }
  });
});
