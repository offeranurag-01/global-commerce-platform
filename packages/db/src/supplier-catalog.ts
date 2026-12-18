import type pg from 'pg';
import { syncSupplierShop } from './supplier-shop.js';
import { lookup } from 'node:dns/promises';
import { isIP } from 'node:net';

/**
 * Supplier catalogues (owner procurement mandate 17 Dec; supplier data for 20-minute RFQ answers, owner 18 Dec 2026).
 * Suppliers upload a CSV in the portal, or give a link to one (for example a Google Sheet published as CSV) that BuySense
 * re-reads once a day. Same columns and checks either way. Only the supplier's own data, sent or linked by the supplier.
 */
export const MAX_CSV_ROWS = 1000;
export function parseCsv(text: string): string[][] {
  const rows: string[][] = []; let row: string[] = []; let cell = ''; let q = false;
  for (let i = 0; i < text.length; i++) {
    const c = text[i];
    if (q) {
      if (c === '"') { if (text[i + 1] === '"') { cell += '"'; i++; } else q = false; } else cell += c;
    } else if (c === '"') q = true;
    else if (c === ',') { row.push(cell); cell = ''; }
    else if (c === '\n' || c === '\r') { if (c === '\r' && text[i + 1] === '\n') i++; row.push(cell); cell = ''; if (row.some((x) => x.trim())) rows.push(row); row = []; }
    else cell += c;
  }
  row.push(cell); if (row.some((x) => x.trim())) rows.push(row);
  return rows;
}

const CSV_COLUMNS = ['sku', 'title', 'category', 'unit_price', 'currency', 'moq', 'lead_days', 'stock', 'ships_from', 'url', 'us_shipping'] as const;
export type CatalogRow = { sku: string; title: string; category: string | null; unitPrice: number; currency: string; moq: number; leadDays: number | null; stock: number | null; shipsFrom: string | null; url: string | null; usShipping: number | null };

export function parseCatalog(text: string): { rows: CatalogRow[]; errors: string[] } {
  const all = parseCsv(text.replace(/^\uFEFF/, ''));
  if (!all.length) return { rows: [], errors: ['The file is empty.'] };
  const head = all[0].map((h) => h.trim().toLowerCase().replace(/\s+/g, '_'));
  const idx = Object.fromEntries(CSV_COLUMNS.map((c) => [c, head.indexOf(c)])) as Record<(typeof CSV_COLUMNS)[number], number>;
  const missing = (['sku', 'title', 'unit_price', 'currency'] as const).filter((c) => idx[c] < 0);
  if (missing.length) return { rows: [], errors: [`Missing column(s): ${missing.join(', ')}. The first row must name the columns.`] };
  const body = all.slice(1);
  if (body.length > MAX_CSV_ROWS) return { rows: [], errors: [`Up to ${MAX_CSV_ROWS} rows per upload. Please split the file.`] };
  const rows: CatalogRow[] = []; const errors: string[] = []; const seen = new Set<string>();
  const get = (r: string[], c: (typeof CSV_COLUMNS)[number]) => (idx[c] >= 0 ? (r[idx[c]] ?? '').trim() : '');
  const int = (v: string) => (v === '' ? null : /^\d+$/.test(v) ? Number(v) : NaN);
  body.forEach((r, i) => {
    const line = i + 2; const sku = get(r, 'sku').slice(0, 100); const title = get(r, 'title').slice(0, 300);
    const price = Number(get(r, 'unit_price').replace(/[$,]/g, '')); const cur = get(r, 'currency').toUpperCase();
    const moq = int(get(r, 'moq')); const lead = int(get(r, 'lead_days')); const stock = int(get(r, 'stock'));
    const from = get(r, 'ships_from').toUpperCase(); const url = get(r, 'url');
    const shipRaw = get(r, 'us_shipping').replace(/[$,]/g, ''); const usShip = shipRaw === '' ? null : Number(shipRaw);
    const bad = !sku ? 'sku is empty' : !title ? 'title is empty' : !(price > 0) ? 'unit_price must be a number above 0'
      : !/^[A-Z]{3}$/.test(cur) ? 'currency must be a 3-letter code like USD' : Number.isNaN(moq) || Number.isNaN(lead) || Number.isNaN(stock) ? 'moq, lead_days and stock must be whole numbers'
      : from && !/^[A-Z]{2}$/.test(from) ? 'ships_from must be a 2-letter country code' : url && !/^https?:\/\//.test(url) ? 'url must start with https://'
      : usShip != null && !(usShip >= 0) ? 'us_shipping must be a number (0 or more), per unit, in the item currency'
      : seen.has(sku) ? 'sku appears twice' : null;
    if (bad) { if (errors.length < 20) errors.push(`Row ${line}: ${bad}.`); return; }
    seen.add(sku);
    rows.push({ sku, title, category: get(r, 'category').slice(0, 100) || null, unitPrice: Math.round(price * 100) / 100, currency: cur,
      moq: moq ?? 1, leadDays: lead, stock, shipsFrom: from || null, url: url.slice(0, 500) || null, usShipping: usShip == null ? null : Math.round(usShip * 100) / 100 });
  });
  return { rows, errors };
}

export async function saveCatalog(db: pg.Pool, supplierId: string, rows: CatalogRow[]): Promise<void> {
  const client = await db.connect();
  try {
    await client.query('BEGIN');
    for (const r of rows) {
      await client.query(`INSERT INTO supplier_catalog_items (supplier_id, sku, title, category, unit_price, currency_code, moq, lead_days, stock, ships_from, url, us_shipping)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12)
        ON CONFLICT (supplier_id, sku) DO UPDATE SET title=EXCLUDED.title, category=EXCLUDED.category, unit_price=EXCLUDED.unit_price, currency_code=EXCLUDED.currency_code,
          moq=EXCLUDED.moq, lead_days=EXCLUDED.lead_days, stock=EXCLUDED.stock, ships_from=EXCLUDED.ships_from, url=EXCLUDED.url, us_shipping=EXCLUDED.us_shipping, updated_at=now()`,
        [supplierId, r.sku, r.title, r.category, r.unitPrice, r.currency, r.moq, r.leadDays, r.stock, r.shipsFrom, r.url, r.usShipping]);
    }
    await client.query('COMMIT');
  } catch (e) { await client.query('ROLLBACK'); throw e; } finally { client.release(); }
}

type FeedFetch = (url: string, init: { signal: AbortSignal; redirect: 'manual'; headers: Record<string, string> }) => Promise<{ ok: boolean; status: number; headers: { get(n: string): string | null }; text(): Promise<string> }>;
type HostCheck = (host: string) => Promise<boolean>;
const privateIp = (ip: string) => /^(10\.|127\.|0\.|169\.254\.|192\.168\.|172\.(1[6-9]|2\d|3[01])\.|100\.(6[4-9]|[7-9]\d|1[01]\d|12[0-7])\.)/.test(ip) || /^(::1$|::$|f[cd]|fe80|::ffff:(10|127|192\.168|169\.254)\.)/i.test(ip);
let feedFetch: FeedFetch = (u, i) => fetch(u, i) as never;
let publicHost: HostCheck = async (host) => {
  if (isIP(host)) return false;
  try { const all = await lookup(host, { all: true }); return all.length > 0 && all.every((a) => !privateIp(a.address)); } catch { return false; }
};
const HEADERS = { 'user-agent': 'BuySenseBot/1.0 (+https://buysense.online; info@buysense.online)', accept: 'text/csv,text/plain,*/*' };
export function setFeedFetchForTests(f: FeedFetch, h: HostCheck) { feedFetch = f; publicHost = h; }

/** A catalogue link must be https, on a public host name (no IP addresses or local network), with no credentials in it. */
export async function checkFeedUrl(raw: string): Promise<string | null> {
  let u: URL; try { u = new URL(raw.trim()); } catch { return 'That is not a valid link.'; }
  if (u.protocol !== 'https:') return 'The link must start with https://';
  if (u.username || u.password) return 'The link must not contain a user name or password.';
  if (u.port && u.port !== '443') return 'The link must use the normal https port.';
  if (!(await publicHost(u.hostname))) return 'That address is not a public website.';
  return null;
}

/** Read a supplier's catalogue link (CSV, up to ~2 MB, 15 s) and save it. Returns what happened, for the portal and Admin. */
export async function syncCatalogFeed(db: pg.Pool, supplierId: string, url: string): Promise<{ ok: boolean; saved: number; errors: string[] }> {
  const fail = async (msg: string) => {
    const result = { ok: false, saved: 0, errors: [msg] };
    await db.query(`UPDATE supplier_accounts SET catalog_feed_synced_at=now(), catalog_feed_result=$2 WHERE id=$1`, [supplierId, JSON.stringify(result)]);
    return result;
  };
  const bad = await checkFeedUrl(url); if (bad) return fail(bad);
  let text: string;
  try {
    // Follow at most 3 redirects (Google Sheets "publish to web" links redirect once), checking every hop is a public https host.
    let at = url; let r = await feedFetch(at, { signal: AbortSignal.timeout(15_000), redirect: 'manual', headers: HEADERS });
    for (let hop = 0; r.status >= 300 && r.status < 400; hop++) {
      const loc = r.headers.get('location');
      if (!loc || hop >= 3) return fail('The link redirects too many times. Please give the final address of the CSV file.');
      at = new URL(loc, at).toString();
      const why = await checkFeedUrl(at); if (why) return fail(`The link redirects to an address we cannot read: ${why}`);
      r = await feedFetch(at, { signal: AbortSignal.timeout(15_000), redirect: 'manual', headers: HEADERS });
    }
    if (!r.ok) return fail(`The link answered with HTTP ${r.status}. Check that it is shared publicly.`);
    const len = Number(r.headers.get('content-length') ?? 0);
    if (len > 2_000_000) return fail('The file is bigger than 2 MB. Please split it.');
    text = await r.text();
    if (text.length > 2_000_000) return fail('The file is bigger than 2 MB. Please split it.');
    if (/^\s*<(!doctype|html)/i.test(text)) return fail('The link opens a web page, not a CSV file. For Google Sheets use File → Share → Publish to web → CSV.');
  } catch { return fail('The link could not be read (timeout or connection error).'); }
  const { rows, errors } = parseCatalog(text);
  if (errors.length) return fail(errors.slice(0, 5).join(' '));
  await saveCatalog(db, supplierId, rows);
  // If the owner listed this supplier's US items in the shop, the shop follows the new catalogue (as for an upload).
  const shop = (await db.query(`SELECT shop_listing FROM supplier_accounts WHERE id=$1`, [supplierId])).rows[0]?.shop_listing === 'on';
  if (shop) await syncSupplierShop(db, supplierId);
  const result = { ok: true, saved: rows.length, errors: [] as string[] };
  await db.query(`UPDATE supplier_accounts SET catalog_feed_synced_at=now(), catalog_feed_result=$2 WHERE id=$1`, [supplierId, JSON.stringify(result)]);
  return result;
}

/** Daily refresh of catalogue links (worker): suppliers whose link was last read over 23 hours ago, a few per run. */
export async function syncDueCatalogFeeds(db: pg.Pool, limit = 5): Promise<{ synced: number; failed: number; supplierIds: string[] }> {
  const due = (await db.query(`SELECT id, catalog_feed_url FROM supplier_accounts WHERE catalog_feed_url IS NOT NULL AND status IN ('pending','verified')
      AND (catalog_feed_synced_at IS NULL OR catalog_feed_synced_at < now() - interval '23 hours') ORDER BY catalog_feed_synced_at NULLS FIRST LIMIT $1`, [limit])).rows;
  let synced = 0, failed = 0;
  for (const d of due) { const r = await syncCatalogFeed(db, d.id, d.catalog_feed_url); if (r.ok) synced++; else failed++; }
  return { synced, failed, supplierIds: due.map((d) => d.id) };
}
