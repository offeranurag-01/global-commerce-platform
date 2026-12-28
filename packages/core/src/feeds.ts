/**
 * Product feed parsing (S8, AC3). Pure functions: no network, no DB.
 * Supports the formats affiliate networks and suppliers actually publish:
 *  - CSV/TSV with a header row (Awin, CJ, Impact, Admitad exports)
 *  - Google Merchant style XML (RSS <item> / Atom <entry> with g: tags)
 *  - JSON (array, or an array at a dotted path)
 * A field mapping translates the source's column names to ours; sensible defaults
 * cover Google Merchant and common network column names.
 * Feed content is untrusted data (HR.11): values are only ever stored, never executed.
 */

import { dropResellerNotes } from './listing-text.js';

export type FeedFormat = 'csv' | 'xml' | 'json';

export interface FeedItem {
  sourceProductId: string;
  title: string;
  description?: string;
  brand?: string;
  gtin?: string;
  mpn?: string;
  price: number;
  currency: string;
  url: string;
  imageUrl?: string;
  availability: 'in_stock' | 'out_of_stock' | 'preorder' | 'unknown';
  category?: string;
  shipping?: number;
  /** Supplier's own delivery estimate, shown to shoppers as-is (e.g. "Ships from a US warehouse, about 3-7 days (supplier estimate)"). */
  deliveryInfo?: string;
}

export type FieldMapping = Partial<Record<keyof FeedItem, string[]>>;

/** Default source-column candidates per field, tried in order (case-insensitive). */
export const DEFAULT_MAPPING: Required<Record<keyof FeedItem, string[]>> = {
  sourceProductId: ['id', 'g:id', 'aw_product_id', 'product_id', 'sku', 'merchant_product_id', 'programname_sku'],
  title: ['title', 'g:title', 'product_name', 'name'],
  description: ['description', 'g:description', 'product_short_description', 'description_short'],
  brand: ['brand', 'g:brand', 'brand_name', 'manufacturer'],
  gtin: ['gtin', 'g:gtin', 'ean', 'upc', 'isbn', 'product_gtin'],
  mpn: ['mpn', 'g:mpn', 'model_number', 'manufacturer_part_number'],
  price: ['sale_price', 'g:sale_price', 'search_price', 'price', 'g:price', 'store_price'],
  currency: ['currency', 'g:currency', 'price_currency'],
  url: ['aw_deep_link', 'link', 'g:link', 'url', 'deeplink', 'buy_url', 'product_url'],
  imageUrl: ['image_link', 'g:image_link', 'merchant_image_url', 'aw_image_url', 'large_image', 'image_url', 'imageurl', 'merchant_thumb_url', 'aw_thumb_url', 'picture'],
  availability: ['availability', 'g:availability', 'in_stock', 'stock_status'],
  category: ['product_type', 'g:product_type', 'google_product_category', 'g:google_product_category', 'category', 'merchant_category', 'category_name'],
  shipping: ['delivery_cost', 'shipping_cost', 'shipping', 'g:shipping'],
  deliveryInfo: ['delivery_time', 'shipping_time', 'delivery_period', 'g:shipping_time'],
};

// ─── CSV ───
export function parseCsv(text: string, delimiter?: string): Record<string, string>[] {
  const src = text.replace(/^﻿/, '');
  const firstLine = src.slice(0, src.indexOf('\n') === -1 ? undefined : src.indexOf('\n'));
  const d = delimiter ?? ([',', '\t', ';', '|'].map((c) => [c, firstLine.split(c).length] as const).sort((a, b) => b[1] - a[1])[0]![0]);
  const rows: string[][] = [];
  let row: string[] = [], field = '', q = false;
  for (let i = 0; i < src.length; i++) {
    const c = src[i]!;
    if (q) {
      if (c === '"') { if (src[i + 1] === '"') { field += '"'; i++; } else q = false; }
      else field += c;
    } else if (c === '"' && field === '') q = true;
    else if (c === d) { row.push(field); field = ''; }
    else if (c === '\n' || c === '\r') {
      if (c === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      if (row.length > 1 || row[0] !== '') rows.push(row);
      row = [];
    } else field += c;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  const [header, ...body] = rows;
  if (!header) return [];
  const keys = header.map((h) => h.trim());
  return body.map((r) => Object.fromEntries(keys.map((k, i) => [k, (r[i] ?? '').trim()])));
}

// ─── XML (flat item elements, Google Merchant style) ───
const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'" };
function decodeXml(s: string): string {
  const cdata = s.match(/^\s*<!\[CDATA\[([\s\S]*?)\]\]>\s*$/);
  if (cdata) return cdata[1]!.trim();
  return s.replace(/&(#x[0-9a-f]+|#\d+|\w+);/gi, (m, e: string) =>
    e[0] === '#' ? String.fromCodePoint(e[1]?.toLowerCase() === 'x' ? parseInt(e.slice(2), 16) : parseInt(e.slice(1), 10)) : ENTITIES[e] ?? m).trim();
}

export function parseXmlItems(text: string): Record<string, string>[] {
  const items: Record<string, string>[] = [];
  const itemRe = /<(item|entry|product)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/gi;
  for (const m of text.matchAll(itemRe)) {
    const body = m[2]!;
    const rec: Record<string, string> = {};
    for (const f of body.matchAll(/<([\w:.-]+)(?:\s[^>]*)?>([\s\S]*?)<\/\1>/g)) {
      const k = f[1]!;
      if (rec[k] === undefined) rec[k] = decodeXml(f[2]!);
    }
    // Atom <link href="..."/>
    const link = body.match(/<link[^>]*href="([^"]+)"[^>]*\/?>/i);
    if (link && rec.link === undefined) rec.link = decodeXml(link[1]!);
    items.push(rec);
  }
  return items;
}

// ─── JSON ───
export function parseJsonItems(text: string, path?: string): Record<string, unknown>[] {
  let v: unknown = JSON.parse(text);
  if (path) for (const k of path.split('.')) v = (v as Record<string, unknown> | undefined)?.[k];
  if (!Array.isArray(v)) throw new Error(`JSON feed: expected an array${path ? ` at ${path}` : ''}`);
  return v as Record<string, unknown>[];
}

// ─── Normalisation ───
function pick(rec: Record<string, unknown>, candidates: string[]): string | undefined {
  const lower = new Map(Object.keys(rec).map((k) => [k.toLowerCase(), k]));
  for (const c of candidates) {
    const k = lower.get(c.toLowerCase());
    if (k === undefined) continue;
    const v = rec[k];
    if (v == null) continue;
    const s = typeof v === 'object' ? JSON.stringify(v) : String(v);
    if (s.trim() !== '') return s.trim();
  }
  return undefined;
}

/** "1,299.00 USD", "USD 12.5", "12,50 EUR", 12.5 → {value, currency?} */
export function parsePrice(raw: string | undefined): { value: number; currency?: string } | null {
  if (!raw) return null;
  const cur = raw.match(/\b([A-Z]{3})\b/)?.[1];
  let n = raw.replace(/[^\d.,-]/g, '');
  if (!n) return null;
  const lastComma = n.lastIndexOf(','), lastDot = n.lastIndexOf('.');
  if (lastComma > lastDot) n = n.replace(/\./g, '').replace(',', '.'); // 1.299,00
  else n = n.replace(/,/g, '');                                       // 1,299.00
  const value = Number(n);
  return Number.isFinite(value) ? { value, currency: cur } : null;
}

function availability(raw: string | undefined): FeedItem['availability'] {
  const s = (raw ?? '').toLowerCase().replace(/[\s_-]+/g, ' ').trim();
  if (!s) return 'unknown';
  if (['in stock', 'instock', 'available', 'yes', '1', 'true'].includes(s)) return 'in_stock';
  if (['out of stock', 'outofstock', 'sold out', 'no', '0', 'false', 'discontinued'].includes(s)) return 'out_of_stock';
  if (['preorder', 'pre order', 'backorder'].includes(s)) return 'preorder';
  return 'unknown';
}

/** Links that open a web page (an album, a shared-file viewer), not a picture. Shown as a product photo they are always broken. */
export function isPicturePageLink(url: string): boolean {
  let u: URL; try { u = new URL(url.trim()); } catch { return true; }
  const h = u.hostname.toLowerCase().replace(/^www\./, '');
  if (/^(m\.)?imgur\.com$/.test(h)) return !/\.(jpe?g|png|webp|gif|avif)$/i.test(u.pathname);
  return h === 'photos.app.goo.gl' || h === 'photos.google.com' || (h === 'drive.google.com' && u.pathname.startsWith('/file/')) || /\.html?$/i.test(u.pathname);
}

const PLAN_WORDS = /\b(?:lifetime|life\s*time|monthly|yearly|annual(?:ly)?|weekly|months?|years?|weeks?|days?|plans?|subscriptions?|offers?|deals?|price|only|usd|eur|gbp|inr|jpy|cad|aud)\b/gi;
/** "Lifetime $20", "1 Year Plan": a price or a term that never says what is being sold. */
export function titleNamesNothing(title: string): boolean {
  return !/\p{L}/u.test(title.replace(PLAN_WORDS, ' '));
}

/** Countries where shoppers read titles in Chinese, Japanese or Korean characters. */
const CJK_COUNTRIES = new Set(['JP', 'CN', 'TW', 'HK', 'MO', 'KR', 'SG']);
const CJK = /[\p{Script=Han}\p{Script=Hiragana}\p{Script=Katakana}\p{Script=Hangul}]/u;

export interface NormaliseResult { items: FeedItem[]; rejected: { index: number; reason: string }[] }

export function normaliseFeed(records: Record<string, unknown>[], opts: { mapping?: FieldMapping; defaultCurrency: string; country?: string }): NormaliseResult {
  const map = { ...DEFAULT_MAPPING, ...(opts.mapping ?? {}) } as Required<Record<keyof FeedItem, string[]>>;
  const items: FeedItem[] = [];
  const rejected: NormaliseResult['rejected'] = [];
  const seen = new Set<string>();
  records.forEach((rec, index) => {
    const id = pick(rec, map.sourceProductId);
    const title = pick(rec, map.title);
    const price = parsePrice(pick(rec, map.price));
    const url = pick(rec, map.url);
    const currency = (pick(rec, map.currency) ?? price?.currency ?? opts.defaultCurrency).toUpperCase();
    const reason =
      !id ? 'missing product id' : !title ? 'missing title' : titleNamesNothing(title) ? 'title does not say what the product is'
      : opts.country && !CJK_COUNTRIES.has(opts.country) && CJK.test(title) ? `title is in a language shoppers in ${opts.country} do not read`
      : !price || price.value <= 0 ? 'missing or invalid price'
      : !url || !/^https:\/\//i.test(url) ? 'missing or non-https product link' : !/^[A-Z]{3}$/.test(currency) ? 'invalid currency'
      : seen.has(id) ? 'duplicate id in feed' : null;
    if (reason) { rejected.push({ index, reason }); return; }
    seen.add(id!);
    // First https image among the candidate columns (Awin's merchant_image_url is often http; aw_image_url is https).
    const img = map.imageUrl.map((k) => rec[k]).find((v): v is string => typeof v === 'string' && /^https:\/\//i.test(v.trim()) && !isPicturePageLink(v))?.trim();
    const ship = parsePrice(pick(rec, map.shipping));
    items.push({
      sourceProductId: id!, title: title!.slice(0, 300), url: url!, price: price!.value, currency,
      description: pick(rec, map.description)?.slice(0, 10_000),
      brand: pick(rec, map.brand)?.slice(0, 120), gtin: pick(rec, map.gtin), mpn: pick(rec, map.mpn)?.slice(0, 80),
      imageUrl: img && /^https:\/\//i.test(img) ? img : undefined,
      availability: availability(pick(rec, map.availability)),
      category: pick(rec, map.category)?.slice(0, 300),
      shipping: ship ? ship.value : undefined,
      deliveryInfo: pick(rec, map.deliveryInfo)?.replace(/\s+/g, ' ').trim().slice(0, 120) || undefined,
    });
  });
  return { items, rejected };
}

export function parseFeed(format: FeedFormat, text: string, opts: { mapping?: FieldMapping; defaultCurrency: string; country?: string; jsonPath?: string; delimiter?: string }): NormaliseResult {
  const records = format === 'csv' ? parseCsv(text, opts.delimiter) : format === 'xml' ? parseXmlItems(text) : parseJsonItems(text, opts.jsonPath);
  return normaliseFeed(records, opts);
}


/**
 * 23 Dec (Google Merchant Center "Additional text found"): supplier titles often carry sales words ("New", "Hot Sale",
 * "2024 New", "Free Shipping"). Google refuses them, so the feed title drops them and is cut at a word boundary.
 * The product page keeps its own title.
 */
const PROMO_WORDS = /\b(?:(?:20\d\d\s+)?new\s+(?:arrival|product|style|design|upgrade)s?|(?:20\d\d\s+)?new|hot\s+(?:sale|selling|item)s?|hot|best\s*sell(?:er|ing)|free\s+shipping|on\s+sale|sale|promotion|discount|limited\s+time)\b/gi;
export function cleanFeedTitle(title: string, max = 150): string {
  let t = dropResellerNotes(title).replace(PROMO_WORDS, ' ').replace(/\s*([,/|+-])\s*(?=[,/|+-])/g, '$1').replace(/^[\s,/|+-]+|[\s,/|+-]+$/g, '').replace(/\s+([,;:])/g, '$1').replace(/\s{2,}/g, ' ').trim();
  t = t.replace(/^[,;:\-\s]+/, '').replace(/[,;:\-\s]+$/, '');
  if (!t) t = title.trim();
  if (t.length <= max) return t;
  const cut = t.slice(0, max + 1);
  const at = cut.lastIndexOf(' ');
  return (at > max * 0.6 ? cut.slice(0, at) : t.slice(0, max)).replace(/[,;:\-\s]+$/, '');
}
