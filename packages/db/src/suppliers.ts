import type pg from 'pg';
import type { FeedItem } from '@gacp/core';

/**
 * Supplier catalogue APIs (S7 dropshipping, print on demand). Read-only: products the owner chose
 * (CJ "My Products", Printful store products, Printify shop products), our cost and delivery cost to
 * the feed's country. No orders are placed here. Credentials only from env:
 * CJ_API_KEY, PRINTFUL_API_TOKEN, PRINTIFY_API_TOKEN (+ optional PRINTIFY_SHOP_ID).
 */
export type SupplierCode = 'cj' | 'printful' | 'printify';
export const SUPPLIERS: Record<SupplierCode, { name: string; website: string; model: 'dropship' | 'print_on_demand'; env: string; endpoint: string }> = {
  cj: { name: 'CJdropshipping', website: 'https://cjdropshipping.com', model: 'dropship', env: 'CJ_API_KEY', endpoint: 'https://developers.cjdropshipping.com/api2.0/v1/product/myProduct/query' },
  printful: { name: 'Printful', website: 'https://www.printful.com', model: 'print_on_demand', env: 'PRINTFUL_API_TOKEN', endpoint: 'https://api.printful.com/store/products' },
  printify: { name: 'Printify', website: 'https://printify.com', model: 'print_on_demand', env: 'PRINTIFY_API_TOKEN', endpoint: 'https://api.printify.com/v1/shops' },
};
const BASE = { cj: 'https://developers.cjdropshipping.com/api2.0/v1', printful: 'https://api.printful.com', printify: 'https://api.printify.com/v1' };
const UA = 'BuySense/1.0 (supplier sync)';
// Owner 17 Dec: 1,000-2,000 marketable products in 7 days, then keep adding. A06 still takes a slice per run (detail + shipping lookups).
const MAX_PRODUCTS = Number(process.env.CJ_MAX_PRODUCTS ?? 5000);
/** `gone`: source ids the supplier says it no longer sells. */
export type SupplierPage = { items: FeedItem[]; total: number; gone?: string[] };

export function configuredSuppliers(env: Record<string, string | undefined>): SupplierCode[] {
  return (Object.keys(SUPPLIERS) as SupplierCode[]).filter((s) => !!env[SUPPLIERS[s].env]);
}

async function call<T>(url: string, init: RequestInit, secrets: string[]): Promise<T> {
  const res = await fetch(url, { ...init, headers: { 'User-Agent': UA, Accept: 'application/json', ...(init.headers as Record<string, string>) }, signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  if (!res.ok) { let m = `${res.status} ${text.slice(0, 200)}`; for (const s of secrets) if (s) m = m.replaceAll(s, '***'); throw new Error(m); }
  return JSON.parse(text) as T;
}
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

// ─── CJdropshipping ───
let cjToken: { key: string; token: string; until: number } | null = null;
export function resetSupplierTokensForTests() { cjToken = null; }
async function cjAccess(key: string): Promise<string> {
  if (cjToken && cjToken.key === key && cjToken.until > Date.now()) return cjToken.token;
  const r = await call<{ result?: boolean; message?: string; data?: { accessToken: string } }>(`${BASE.cj}/authentication/getAccessToken`,
    { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ apiKey: key }) }, [key]);
  if (!r.data?.accessToken) throw new Error(`CJ sign-in refused: ${r.message ?? 'no token'}`);
  cjToken = { key, token: r.data.accessToken, until: Date.now() + 12 * 3600_000 };
  return cjToken.token;
}
async function cjGet<T>(key: string, path: string, q: Record<string, string | number>): Promise<T> {
  const token = await cjAccess(key);
  const u = new URL(BASE.cj + path); for (const [k, v] of Object.entries(q)) u.searchParams.set(k, String(v));
  await sleep(Number(process.env.CJ_QPS_DELAY_MS ?? 1100)); // CJ allows 1 request per second
  const r = await call<{ result?: boolean; code?: number; message?: string; data: T }>(u.toString(), { headers: { 'CJ-Access-Token': token } }, [key, token]);
  if (r.result === false) throw new Error(`CJ ${path}: ${r.message ?? r.code}`);
  return r.data;
}

/**
 * A62 Product Finder (owner 17 Dec 2026): search CJ's public catalogue for something shoppers asked for and we don't stock.
 * Only items held in the given warehouse country are returned (fast local delivery). Read-only.
 */
export interface CjCandidate { id: string; name: string; sku: string; image: string | null; sellPrice: number | null; category: string | null }
export async function cjSearchProducts(env: Record<string, string | undefined>, keyword: string, country = 'US', size = 10, page = 1): Promise<CjCandidate[]> {
  const key = env.CJ_API_KEY; if (!key) throw new Error('CJ_API_KEY not set');
  const d = await cjGet<{ content?: { productList?: Record<string, unknown>[] }[] }>(key, '/product/listV2', { keyWord: keyword.slice(0, 100), countryCode: country, page, size });
  const list = (d?.content ?? []).flatMap((c) => c.productList ?? []);
  return list.map((p) => ({ id: String(p.id ?? ''), name: String(p.nameEn ?? ''), sku: String(p.sku ?? ''), image: p.bigImage ? String(p.bigImage) : null,
    sellPrice: Number.isFinite(Number(String(p.sellPrice ?? '').split(/[-~ ]/)[0])) && String(p.sellPrice ?? '') !== '' ? Number(String(p.sellPrice).split(/[-~ ]/)[0]) : null,
    category: p.threeCategoryName ? String(p.threeCategoryName) : p.oneCategoryName ? String(p.oneCategoryName) : null }))
    .filter((p) => p.id && p.name);
}
/** Adds a CJ product to the account's My Products, which A06 imports through the normal quality and pricing gates. Already-added counts as done. */
export async function cjAddToMyProducts(env: Record<string, string | undefined>, productId: string): Promise<'added' | 'already'> {
  const key = env.CJ_API_KEY; if (!key) throw new Error('CJ_API_KEY not set');
  const token = await cjAccess(key);
  await sleep(Number(process.env.CJ_QPS_DELAY_MS ?? 1100));
  const r = await call<{ result?: boolean; message?: string; code?: number }>(`${BASE.cj}/product/addToMyProduct`,
    { method: 'POST', headers: { 'Content-Type': 'application/json', 'CJ-Access-Token': token }, body: JSON.stringify({ productId }) }, [key, token]);
  if (r.result === false) { if (/already|been added/i.test(r.message ?? '')) return 'already'; throw new Error(`CJ addToMyProduct: ${r.message ?? r.code}`); }
  return 'added';
}

async function cjItems(key: string, country: string, start: number, n: number): Promise<SupplierPage> {
  // My Products, paged (50 a page, up to MAX_PRODUCTS). Stops if a page repeats, in case paging params are ignored.
  const all: { productId: string }[] = []; const ids = new Set<string>();
  // Only the pages this slice needs are read (a 2,000-item list would otherwise cost 40 calls per run); total comes from CJ.
  let total = 0;
  for (let page = 1; page <= Math.ceil(MAX_PRODUCTS / 50); page++) {
    const r = await cjGet<{ content?: { productId: string }[]; totalPages?: number; totalRecords?: number; total?: number }>(key, '/product/myProduct/query', { pageNum: page, pageSize: 50 });
    const fresh = (r.content ?? []).filter((p) => !ids.has(p.productId));
    for (const p of fresh) { ids.add(p.productId); all.push(p); }
    const lastPage = !fresh.length || page >= Number(r.totalPages ?? 1);
    total = lastPage ? all.length : Math.max(all.length, Number(r.totalRecords ?? r.total ?? 0) || Number(r.totalPages ?? 1) * 50);
    if (!fresh.length || all.length >= MAX_PRODUCTS || page >= Number(r.totalPages ?? 1) || all.length >= start + n) break;
  }
  total = Math.min(total || all.length, MAX_PRODUCTS);
  all.splice(MAX_PRODUCTS);
  const out: FeedItem[] = [], gone: string[] = [];
  for (const p of all.slice(start, start + n)) {
    let d: { pid: string; productNameEn: string; productSku: string; bigImage?: string; description?: string; categoryName?: string;
      variants?: { vid: string; variantSellPrice: number | string; inventories?: { countryCode: string; totalInventory: number }[] }[] };
    try { d = await cjGet<typeof d>(key, '/product/query', { pid: p.productId }); } catch (e) {
      // 26 Dec: one withdrawn product stayed in My Products and stopped every import. Only CJ's own "removed" answer is skipped.
      if (!/removed from shelves/i.test((e as Error).message)) throw e;
      gone.push(`cj:${p.productId}`); continue;
    }
    const vs = (d.variants ?? []).map((v) => ({ ...v, cost: Number(v.variantSellPrice) })).filter((v) => Number.isFinite(v.cost)).sort((a, b) => a.cost - b.cost);
    // Faster US delivery (owner checklist 4): prefer a variant with stock in CJ's US warehouse, then ship from there.
    const usStock = (x: (typeof vs)[number]) => (x.inventories ?? []).filter((i) => i.countryCode === country).reduce((n, i) => n + (Number(i.totalInventory) || 0), 0);
    const local = country === 'US' ? vs.find((x) => usStock(x) > 0) : undefined;
    const v = local ?? vs[0];
    if (!v) continue;
    let stock = (v.inventories ?? []).reduce((n, i) => n + (Number(i.totalInventory) || 0), 0);
    if (stock <= 0) {
      // /product/query often omits inventories; ask CJ's stock endpoint for this variant (14 Dec: CJ items showed "unknown").
      try {
        const inv = await cjGet<Record<string, unknown>[] | null>(key, '/product/stock/queryByVid', { vid: v.vid });
        const num = (r: Record<string, unknown>) => Number(r.totalInventoryNum ?? r.totalInventory ?? r.storageNum ?? (Number(r.cjInventoryNum ?? 0) + Number(r.factoryInventoryNum ?? 0))) || 0;
        stock = (inv ?? []).reduce((n, r) => n + num(r), 0);
      } catch { /* stock stays unknown: the offer is not sold until stock is confirmed */ }
    }
    let shipping: number | undefined;
    let deliveryInfo: string | undefined;
    try {
      await sleep(Number(process.env.CJ_QPS_DELAY_MS ?? 1100));
      const token = await cjAccess(key);
      const from = local ? country : 'CN';
      const f = await call<{ data?: { logisticPrice: number | string; logisticName: string; logisticAging?: string }[] }>(`${BASE.cj}/logistic/freightCalculate`,
        { method: 'POST', headers: { 'Content-Type': 'application/json', 'CJ-Access-Token': token }, body: JSON.stringify({ startCountryCode: from, endCountryCode: country, products: [{ quantity: 1, vid: v.vid }] }) }, [key, token]);
      const opts = (f.data ?? []).map((x) => ({ price: Number(x.logisticPrice), aging: String(x.logisticAging ?? '').trim() })).filter((x) => Number.isFinite(x.price)).sort((a, b) => a.price - b.price);
      if (opts.length) {
        shipping = opts[0]!.price;
        const days = /^\d{1,2}(\s*-\s*\d{1,2})?$/.test(opts[0]!.aging) ? opts[0]!.aging.replace(/\s+/g, '') : null;
        deliveryInfo = `${local ? 'Ships from a US warehouse' : 'Ships from the supplier abroad'}${days ? `, about ${days} days (supplier estimate)` : ''}`;
      }
    } catch { /* unknown shipping → not priced (S7.6) */ }
    out.push({ sourceProductId: `cj:${d.pid}`, title: d.productNameEn, description: d.description?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000),
      price: v.cost, currency: 'USD', url: `https://cjdropshipping.com/product/-p-${d.pid}.html`, imageUrl: d.bigImage,
      availability: stock > 0 ? 'in_stock' : 'unknown', category: d.categoryName?.replace(/ \/ /g, ' > '), shipping, deliveryInfo });
  }
  return { items: out, total, gone };
}

// ─── Printful (store-level private token) ───
async function printfulItems(token: string, country: string, start: number, n: number): Promise<SupplierPage> {
  const h = { Authorization: `Bearer ${token}` };
  const list = await call<{ result: { id: number; name: string; thumbnail_url?: string }[] }>(`${BASE.printful}/store/products?limit=100`, { headers: h }, [token]);
  const out: FeedItem[] = [];
  const all = list.result.slice(0, MAX_PRODUCTS);
  for (const p of all.slice(start, start + n)) {
    const d = await call<{ result: { sync_product: { id: number; name: string; thumbnail_url?: string }; sync_variants: { variant_id: number; availability_status?: string; product?: { image?: string; name?: string }; files?: { preview_url?: string }[] }[] } }>(
      `${BASE.printful}/store/products/${p.id}`, { headers: h }, [token]);
    const live = d.result.sync_variants.filter((v) => !v.availability_status || v.availability_status === 'active');
    const v = live[0] ?? d.result.sync_variants[0];
    if (!v) continue;
    const cat = await call<{ result: { variant: { price: string }; product?: { type_name?: string; description?: string } } }>(`${BASE.printful}/products/variant/${v.variant_id}`, { headers: h }, [token]);
    let shipping: number | undefined;
    try {
      const s = await call<{ result: { rate: string; currency: string }[] }>(`${BASE.printful}/shipping/rates`,
        { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient: { country_code: country }, items: [{ variant_id: v.variant_id, quantity: 1 }], currency: 'USD' }) }, [token]);
      const rates = s.result.map((r) => Number(r.rate)).filter(Number.isFinite);
      if (rates.length) shipping = Math.min(...rates);
    } catch { /* unknown shipping */ }
    out.push({ sourceProductId: `printful:${d.result.sync_product.id}`, title: d.result.sync_product.name, description: cat.result.product?.description?.slice(0, 4000),
      price: Number(cat.result.variant.price), currency: 'USD', url: `https://www.printful.com/dashboard/sync/update?id=${d.result.sync_product.id}`,
      imageUrl: v.files?.find((f) => f.preview_url)?.preview_url ?? d.result.sync_product.thumbnail_url, availability: live.length ? 'in_stock' : 'out_of_stock',
      category: cat.result.product?.type_name, shipping });
  }
  return { items: out, total: all.length };
}

// ─── Printify (personal access token) ───
export async function printifyShopId(token: string, configured?: string): Promise<number> {
  if (configured && /^\d+$/.test(configured)) return Number(configured);
  const shops = await call<{ id: number; title: string; sales_channel: string }[]>(`${BASE.printify}/shops.json`, { headers: { Authorization: `Bearer ${token}` } }, [token]);
  const pick = shops.find((s) => /api|custom/i.test(s.sales_channel)) ?? (shops.length === 1 ? shops[0] : undefined);
  if (!pick) throw new Error(`choose a shop: set PRINTIFY_SHOP_ID (shops: ${shops.map((s) => `${s.id} ${s.title} [${s.sales_channel}]`).join('; ') || 'none'})`);
  return pick.id;
}
type PrintifyProduct = { id: string; title: string; description?: string; blueprint_id: number; print_provider_id: number; images?: { src: string; is_default?: boolean }[];
  variants: { id: number; cost: number; is_enabled: boolean; is_available: boolean }[] };
async function printifyItems(token: string, country: string, shopEnv: string | undefined, start: number, n: number): Promise<SupplierPage> {
  const h = { Authorization: `Bearer ${token}` };
  const shop = await printifyShopId(token, shopEnv);
  const all: PrintifyProduct[] = [];
  for (let page = 1; all.length < MAX_PRODUCTS; page++) {
    const r = await call<{ data: PrintifyProduct[]; last_page?: number }>(`${BASE.printify}/shops/${shop}/products.json?limit=50&page=${page}`, { headers: h }, [token]);
    all.push(...r.data);
    if (!r.last_page || page >= r.last_page || !r.data.length) break;
  }
  const list = all.slice(0, MAX_PRODUCTS);
  const out: FeedItem[] = [];
  const shipCache = new Map<string, { profiles: { variant_ids: number[]; first_item: { cost: number; currency: string }; countries: string[] }[] }>();
  for (const p of list.slice(start, start + n)) {
    const vs = p.variants.filter((v) => v.is_enabled).sort((a, b) => a.cost - b.cost);
    const v = vs.find((x) => x.is_available) ?? vs[0];
    if (!v) continue;
    const key = `${p.blueprint_id}/${p.print_provider_id}`;
    let shipping: number | undefined;
    try {
      if (!shipCache.has(key)) shipCache.set(key, await call(`${BASE.printify}/catalog/blueprints/${p.blueprint_id}/print_providers/${p.print_provider_id}/shipping.json`, { headers: h }, [token]));
      const profs = shipCache.get(key)!.profiles.filter((x) => x.variant_ids.includes(v.id));
      const prof = profs.find((x) => x.countries.includes(country)) ?? profs.find((x) => x.countries.includes('REST_OF_THE_WORLD'));
      if (prof && prof.first_item.currency === 'USD') shipping = prof.first_item.cost / 100;
    } catch { /* unknown shipping */ }
    out.push({ sourceProductId: `printify:${p.id}`, title: p.title, description: p.description?.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 4000),
      price: v.cost / 100, currency: 'USD', url: `https://printify.com/app/editor/${p.id}`, imageUrl: (p.images?.find((i) => i.is_default) ?? p.images?.[0])?.src,
      availability: v.is_available ? 'in_stock' : 'out_of_stock', shipping });
  }
  return { items: out, total: list.length };
}

/** Items for one supplier feed: our cost (USD) and cheapest delivery to `country`. Shipping unknown → the importer leaves it unpriced. */
export async function supplierItems(code: SupplierCode, env: Record<string, string | undefined>, country: string, start = 0, n = 10): Promise<SupplierPage> {
  const key = env[SUPPLIERS[code].env];
  if (!key) throw new Error(`env ${SUPPLIERS[code].env} not set`);
  if (code === 'cj') return cjItems(key, country, start, n);
  if (code === 'printful') return printfulItems(key, country, start, n);
  return printifyItems(key, country, env.PRINTIFY_SHOP_ID, start, n);
}

/** Supplier row + one API feed per supplier for the delivery country (env SUPPLIER_SHIP_TO, default US). */
export async function ensureSupplierFeed(db: pg.Pool, code: SupplierCode, country: string): Promise<{ supplierId: string; feedId: string; created: boolean }> {
  const s = SUPPLIERS[code];
  const sup = (await db.query(`INSERT INTO suppliers (name, website, status, api_available, ships_to) VALUES ($1,$2,'verified',true,ARRAY[$3::char(2)])
      ON CONFLICT (name) DO UPDATE SET api_available=true, verified_at=now(),
        status = CASE WHEN suppliers.status IN ('suspended','rejected') THEN suppliers.status ELSE 'verified' END,
        ships_to = CASE WHEN $3::char(2) = ANY(suppliers.ships_to) THEN suppliers.ships_to ELSE suppliers.ships_to || ARRAY[$3::char(2)] END
      RETURNING id`, [s.name, s.website, country])).rows[0].id as string;
  const name = `${s.name} API → ${country}`;
  // A06's requirement: an authorised feed now exists
  await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements', jsonb_build_array($1::text))
    ON CONFLICT (key) DO UPDATE SET value = CASE WHEN system_settings.value ? $1 THEN system_settings.value ELSE system_settings.value || jsonb_build_array($1::text) END`, ['at least one authorised product feed configured']);
  const ex = (await db.query(`SELECT id FROM product_feeds WHERE name=$1`, [name])).rows[0];
  if (ex) return { supplierId: sup, feedId: ex.id, created: false };
  const f = await db.query(`INSERT INTO product_feeds (name, merchant_name, supplier_id, model, format, url, country_code, default_currency, links_are_tracked, usage_authorisation, image_usage_rights, source, max_rows_per_run)
      VALUES ($1,$2,$3,$4,'json',$5,$6,'USD',false,$7,$8,$9,$10) RETURNING id`,
    [name, s.name, sup, s.model, s.endpoint, country, `Our own ${s.name} account (supplier terms); products the owner chose there`,
     code === 'cj' ? 'Supplier product images supplied for resellers by CJdropshipping' : `Mockups of our own ${s.name} products`, `api:${code}`, code === 'cj' ? 25 : 25]);
  return { supplierId: sup, feedId: f.rows[0].id, created: true };
}

// ─── Read-only shipping quote for one product to one country (23 Dec dry run for SG/AU/CA) ───
export interface ShippingQuote { shipping: number; currency: 'USD'; days: string | null; method: string | null; shipsFrom: string }
/**
 * What the supplier charges to deliver one unit of an imported product to `country`. Read-only: it asks the supplier's
 * shipping/freight API and changes nothing on our side or theirs. Returns null when the supplier has no rate for that country.
 */
export async function shippingQuote(env: Record<string, string | undefined>, sourceProductId: string, country: string): Promise<ShippingQuote | null> {
  const [code, id] = sourceProductId.split(':');
  if (!id || !/^[A-Z]{2}$/.test(country)) return null;
  if (code === 'cj') {
    const key = env[SUPPLIERS.cj.env]; if (!key) throw new Error('CJ_API_KEY not set');
    const d = await cjGet<{ variants?: { vid: string; variantSellPrice: number | string; inventories?: { countryCode: string; totalInventory: number }[] }[] }>(key, '/product/query', { pid: id });
    const vs = (d.variants ?? []).map((v) => ({ ...v, cost: Number(v.variantSellPrice) })).filter((v) => Number.isFinite(v.cost)).sort((a, b) => a.cost - b.cost);
    const localStock = (x: (typeof vs)[number]) => (x.inventories ?? []).filter((i) => i.countryCode === country).reduce((n, i) => n + (Number(i.totalInventory) || 0), 0);
    const local = vs.find((x) => localStock(x) > 0);
    const v = local ?? vs[0]; if (!v) return null;
    await sleep(Number(process.env.CJ_QPS_DELAY_MS ?? 1100));
    const token = await cjAccess(key);
    const from = local ? country : 'CN';
    const f = await call<{ data?: { logisticPrice: number | string; logisticName: string; logisticAging?: string }[] }>(`${BASE.cj}/logistic/freightCalculate`,
      { method: 'POST', headers: { 'Content-Type': 'application/json', 'CJ-Access-Token': token }, body: JSON.stringify({ startCountryCode: from, endCountryCode: country, products: [{ quantity: 1, vid: v.vid }] }) }, [key, token]);
    const opts = (f.data ?? []).map((x) => ({ price: Number(x.logisticPrice), name: x.logisticName, aging: String(x.logisticAging ?? '').trim() })).filter((x) => Number.isFinite(x.price)).sort((a, b) => a.price - b.price);
    if (!opts.length) return null;
    return { shipping: opts[0]!.price, currency: 'USD', days: opts[0]!.aging || null, method: opts[0]!.name ?? null, shipsFrom: from };
  }
  if (code === 'printful') {
    const token = env[SUPPLIERS.printful.env]; if (!token) throw new Error('PRINTFUL_API_TOKEN not set');
    const h = { Authorization: `Bearer ${token}` };
    const d = await call<{ result: { sync_variants: { variant_id: number; availability_status?: string }[] } }>(`${BASE.printful}/store/products/${id}`, { headers: h }, [token]);
    const v = d.result.sync_variants.find((x) => !x.availability_status || x.availability_status === 'active') ?? d.result.sync_variants[0]; if (!v) return null;
    const s = await call<{ result: { rate: string; currency: string; name?: string; minDeliveryDays?: number; maxDeliveryDays?: number }[] }>(`${BASE.printful}/shipping/rates`,
      { method: 'POST', headers: { ...h, 'Content-Type': 'application/json' }, body: JSON.stringify({ recipient: { country_code: country }, items: [{ variant_id: v.variant_id, quantity: 1 }], currency: 'USD' }) }, [token]);
    const r = s.result.map((x) => ({ ...x, n: Number(x.rate) })).filter((x) => Number.isFinite(x.n)).sort((a, b) => a.n - b.n)[0];
    if (!r) return null;
    return { shipping: r.n, currency: 'USD', days: r.minDeliveryDays != null && r.maxDeliveryDays != null ? `${r.minDeliveryDays}-${r.maxDeliveryDays}` : null, method: r.name ?? null, shipsFrom: 'Printful' };
  }
  if (code === 'printify') {
    const token = env[SUPPLIERS.printify.env]; if (!token) throw new Error('PRINTIFY_API_TOKEN not set');
    const h = { Authorization: `Bearer ${token}` };
    const shop = await printifyShopId(token, env.PRINTIFY_SHOP_ID);
    const p = await call<PrintifyProduct>(`${BASE.printify}/shops/${shop}/products/${id}.json`, { headers: h }, [token]);
    const vs = p.variants.filter((v) => v.is_enabled).sort((a, b) => a.cost - b.cost);
    const v = vs.find((x) => x.is_available) ?? vs[0]; if (!v) return null;
    const s = await call<{ profiles: { variant_ids: number[]; first_item: { cost: number; currency: string }; countries: string[] }[] }>(
      `${BASE.printify}/catalog/blueprints/${p.blueprint_id}/print_providers/${p.print_provider_id}/shipping.json`, { headers: h }, [token]);
    const profs = s.profiles.filter((x) => x.variant_ids.includes(v.id));
    const prof = profs.find((x) => x.countries.includes(country)) ?? profs.find((x) => x.countries.includes('REST_OF_THE_WORLD'));
    if (!prof || prof.first_item.currency !== 'USD') return null;
    return { shipping: prof.first_item.cost / 100, currency: 'USD', days: null, method: prof.countries.includes(country) ? 'standard' : 'rest of the world', shipsFrom: `Printify provider ${p.print_provider_id}` };
  }
  return null;
}
