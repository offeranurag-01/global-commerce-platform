/*! BuySense JavaScript SDK v0.1.0 (free). Docs: https://buysense.online/developers/integrations
 * Works in Node 18+, Deno, Bun, browsers and edge runtimes (uses fetch). Get a free key at https://buysense.online/developers/keys
 *   import { BuySense } from 'https://buysense.online/sdk/buysense.mjs';   // or copy this file into your project
 *   const bs = new BuySense({ apiKey: process.env.BUYSENSE_API_KEY });
 *   const { results } = await bs.searchProducts({ q: 'mesh office chair', country: 'US' });
 */
export class BuySenseError extends Error {
  constructor(status, message, body) { super(message); this.name = 'BuySenseError'; this.status = status; this.body = body; }
}

export class BuySense {
  /** @param {{ apiKey: string, baseUrl?: string, fetch?: typeof fetch }} opts */
  constructor(opts) {
    if (!opts || !opts.apiKey) throw new Error('BuySense: apiKey is required (free key: https://buysense.online/developers/keys)');
    this.apiKey = opts.apiKey; this.baseUrl = (opts.baseUrl || 'https://buysense.online/api').replace(/\/$/, ''); this.fetch = opts.fetch || globalThis.fetch;
  }
  async request(method, path, body) {
    const res = await this.fetch(this.baseUrl + path, { method, headers: { 'X-API-Key': this.apiKey, ...(body ? { 'content-type': 'application/json' } : {}) }, body: body ? JSON.stringify(body) : undefined });
    const text = await res.text(); let data = null; try { data = text ? JSON.parse(text) : null; } catch { data = text; }
    if (!res.ok) throw new BuySenseError(res.status, (data && data.message) || `HTTP ${res.status}`, data);
    return data;
  }
  /** Products with their lowest live offer. @param {{ q: string, country?: string, maxPrice?: number, limit?: number }} p */
  searchProducts(p) { const q = new URLSearchParams(); for (const [k, v] of Object.entries(p || {})) if (v != null) q.set(k, String(v)); return this.request('GET', '/v1/products?' + q); }
  /** All live offers, page URL and buyTiming ("buy now or wait?") for one product. */
  getProduct(slug) { return this.request('GET', '/v1/products/' + encodeURIComponent(slug)); }
  /** Deterministic total-cost comparison of 2-20 supplier quotes. */
  compareQuotes(body) { return this.request('POST', '/v1/quotes/compare', body); }
  /** Post a request for quotation; the buyer confirms by email before suppliers see it. */
  createRfq(body) { return this.request('POST', '/v1/rfqs', body); }
  /** Start a Price Watch ({ email, request, maxPrice, currency, brand?, country?, days?: 30|60|90 }); the shopper confirms by email. */
  createPriceWatch(body) { return this.request('POST', '/v1/watches', body); }
  /** Your key's usage today. */
  usage() { return this.request('GET', '/v1/usage'); }
}
export default BuySense;
