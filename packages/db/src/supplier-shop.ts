/**
 * Owner item 10 (17 Dec 2026): sell US-stocked items from verified portal suppliers in the shop (US domestic fulfilment).
 * Deterministic: no AI, nothing ordered or paid. Only items that can be dropshipped one unit at a time from the US in USD,
 * with the supplier's own US shipping cost, are imported; A15 then prices them from cost and A09 publishes them.
 * Items that stop qualifying (removed, out of stock, no longer US) go stale and leave the shop.
 */
import type pg from 'pg';
import type { FeedItem } from '@gacp/core';
import { importFeedItems, startBatch, finishBatch, type FeedRow, type ImportStats } from './importer.js';

export interface ShopEligibility { ok: boolean; reason?: string }

/** Why a catalogue item can or can't be sold in the US shop. */
export function shopEligible(i: { ships_from: string | null; currency_code: string; us_shipping: number | string | null; moq: number }): ShopEligibility {
  if (i.ships_from !== 'US') return { ok: false, reason: 'ships_from is not US' };
  if (i.currency_code !== 'USD') return { ok: false, reason: 'price is not in USD' };
  if (i.us_shipping == null) return { ok: false, reason: 'no us_shipping cost' };
  if (Number(i.moq) !== 1) return { ok: false, reason: 'minimum order above 1 (cannot ship single units)' };
  return { ok: true };
}

const merchantName = (company: string, id: string) => `${company.slice(0, 80)} (BuySense supplier ${id.slice(0, 8)})`;

/** Creates the supplier + feed records on first use. Called only after the owner recorded the dropship agreement. */
async function ensureFeed(db: pg.Pool, s: { id: string; company: string; website: string | null; shop_supplier_id: string | null; shop_feed_id: string | null; shop_agreement_note: string | null }) {
  let supplierId = s.shop_supplier_id; let feedId = s.shop_feed_id;
  const name = merchantName(s.company, s.id);
  if (!supplierId) supplierId = (await db.query(`INSERT INTO suppliers (name, website, status, ships_from, ships_to, ordering_verified, verified_at, notes)
      VALUES ($1,$2,'verified',ARRAY['US']::char(2)[],ARRAY['US']::char(2)[],false,now(),'BuySense supplier portal; orders placed by the owner')
      ON CONFLICT (name) DO UPDATE SET status = CASE WHEN suppliers.status IN ('suspended','rejected') THEN suppliers.status ELSE 'verified' END RETURNING id`,
    [name, s.website])).rows[0].id;
  if (!feedId) feedId = (await db.query(`INSERT INTO product_feeds (name, merchant_name, supplier_id, model, format, url, country_code, default_currency, links_are_tracked,
      usage_authorisation, image_usage_rights, source, enabled) VALUES ($1,$1,$2,'dropship','json','https://buysense.online/supplier','US','USD',false,$3,NULL,'portal',false) RETURNING id`,
    [name, supplierId, `Supplier's written dropship agreement recorded by the owner: ${(s.shop_agreement_note ?? '').slice(0, 300)}`])).rows[0].id;
  await db.query(`UPDATE supplier_accounts SET shop_supplier_id=$2, shop_feed_id=$3 WHERE id=$1`, [s.id, supplierId, feedId]);
  return { supplierId, feedId };
}

/** Imports the supplier's qualifying items into the shop pipeline; items that no longer qualify go stale. Safe to re-run. */
export async function syncSupplierShop(db: pg.Pool, supplierAccountId: string) {
  const s = (await db.query(`SELECT id, company, website, status, shop_listing, shop_agreement_note, shop_supplier_id, shop_feed_id FROM supplier_accounts WHERE id=$1`, [supplierAccountId])).rows[0];
  if (!s) throw new Error('supplier not found');
  if (s.shop_listing !== 'on' || s.status !== 'verified') {
    // Listing switched off or account no longer verified: everything from this supplier leaves the shop.
    const n = s.shop_feed_id ? (await db.query(`UPDATE offers o SET status='stale' FROM product_feeds f WHERE f.id=$1 AND o.source_merchant=f.merchant_name AND o.status <> 'stale' RETURNING o.id`, [s.shop_feed_id])).rowCount : 0;
    const result = { listed: 0, imported: 0, withdrawn: n ?? 0, skipped: [] as { sku: string; reason: string }[] };
    await db.query(`UPDATE supplier_accounts SET shop_synced_at=now(), shop_sync_result=$2 WHERE id=$1`, [s.id, JSON.stringify(result)]);
    return result;
  }
  const { feedId } = await ensureFeed(db, s);
  const feed = (await db.query(`SELECT * FROM product_feeds WHERE id=$1`, [feedId])).rows[0] as FeedRow;
  const items = (await db.query(`SELECT sku, title, category, unit_price::float unit_price, currency_code, moq, lead_days, stock, ships_from, url, us_shipping::float us_shipping
      FROM supplier_catalog_items WHERE supplier_id=$1 ORDER BY sku`, [s.id])).rows;
  const skipped: { sku: string; reason: string }[] = []; const feedItems: FeedItem[] = [];
  for (const i of items) {
    const e = shopEligible(i);
    if (!e.ok) { skipped.push({ sku: i.sku, reason: e.reason! }); continue; }
    const lead = i.lead_days == null ? null : Number(i.lead_days);
    feedItems.push({ sourceProductId: i.sku, title: i.title, price: i.unit_price, currency: 'USD', shipping: i.us_shipping, category: i.category ?? undefined,
      url: i.url ?? s.website ?? 'https://buysense.online/supplier', availability: i.stock === 0 ? 'out_of_stock' : 'in_stock',
      deliveryInfo: lead == null ? 'Ships from a US supplier (supplier estimate)' : `Ships from a US supplier within about ${lead} day${lead === 1 ? '' : 's'}, then US delivery (supplier estimate)` });
  }
  const stats: ImportStats = { seen: 0, created: 0, updated: 0, rejected: 0, capped: 0, priceChanges: 0, errors: [] };
  if (feedItems.length) {
    const batch = await startBatch(db, feed, 'feed_json');
    await importFeedItems(db, feed, feedItems, batch, stats);
    await finishBatch(db, batch, stats, stats.errors.length ? 'partial' : 'succeeded');
  }
  const keep = feedItems.map((i) => i.sourceProductId);
  const withdrawn = (await db.query(`UPDATE offers SET status='stale' WHERE source_merchant=$1 AND NOT (source_product_id = ANY($2)) AND status <> 'stale' RETURNING id`,
    [feed.merchant_name, keep])).rowCount ?? 0;
  const result = { listed: feedItems.length, imported: stats.created, updated: stats.updated, withdrawn, skipped: skipped.slice(0, 50), skippedCount: skipped.length, errors: stats.errors.slice(0, 10) };
  await db.query(`UPDATE supplier_accounts SET shop_synced_at=now(), shop_sync_result=$2 WHERE id=$1`, [s.id, JSON.stringify(result)]);
  return result;
}
