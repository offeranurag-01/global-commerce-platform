/**
 * Feed importer (S8, AC3, AC4, AC10). Writes normalised feed items into the catalogue:
 * one canonical product per real product, one offer per (merchant, source id, country),
 * provenance on every offer, price history on every change. Re-importing the same feed
 * updates rows and never duplicates them. New products start in `research`; validation,
 * categorisation and scoring agents decide whether they go live.
 */
import type pg from 'pg';
import { createHash } from 'node:crypto';
import { extractSpecs, canonicalKey, normaliseGtin, normaliseText, screenProduct, SCREEN_VERSION, type FeedItem } from '@gacp/core';
import { slugify } from './seed.js';

export interface FeedRow {
  id: string; name: string; merchant_name: string; programme_id: string | null; supplier_id: string | null;
  model: string; country_code: string; default_currency: string; links_are_tracked: boolean;
  usage_authorisation: string; image_usage_rights: string | null; default_commission_rate: number | string | null; source?: string | null;
}

const DIRECT = ['dropship', 'print_on_demand'];

/** Default variable costs for direct sales; owner-editable in system_settings.direct_cost_defaults. Estimates, not quotes. */
async function costDefaults(db: pg.Pool) {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key='direct_cost_defaults'`)).rows[0]?.value ?? {};
  return {
    packaging: Number(v.packaging ?? 0), paymentFixedFee: Number(v.paymentFixedFee ?? 0.3), dutiesAndTaxes: Number(v.dutiesAndTaxes ?? 0),
    paymentProcessingRate: Number(v.paymentProcessingRate ?? 0.044), fxRate: Number(v.fxRate ?? 0.03), returnProvisionRate: Number(v.returnProvisionRate ?? 0.03),
    replacementProvisionRate: Number(v.replacementProvisionRate ?? 0.01), riskReserveRate: Number(v.riskReserveRate ?? 0.01),
  };
}

/** Supplier feeds give OUR COST, not a selling price. The selling price is set later by dynamic pricing (A15). */
function costBreakdown(it: FeedItem, d: Awaited<ReturnType<typeof costDefaults>>, model?: string, source?: string | null) {
  // Delivery cost unknown: CJdropshipping items (its freight quote often fails) are priced over a conservative flat
  // estimate, SUPPLIER_FALLBACK_SHIPPING_USD (default 12), so they can be sold; the price includes delivery (17 Dec, owner:
  // "make all products live"). Other feeds stay unpriced (S7.6).
  const fallback = Number(process.env.SUPPLIER_FALLBACK_SHIPPING_USD ?? 12);
  const estimated = it.shipping == null && model === 'dropship' && source === 'api:cj' && it.currency === 'USD' && fallback > 0;
  if (it.shipping == null && !estimated) return null;
  const shipping = estimated ? fallback : it.shipping!;
  return {
    ...(estimated ? { shippingEstimated: true } : {}),
    fixed: { supplierCost: it.price, shipping, packaging: d.packaging, paymentFixedFee: d.paymentFixedFee, dutiesAndTaxes: d.dutiesAndTaxes },
    rates: { paymentProcessingRate: d.paymentProcessingRate, fxRate: d.fxRate, returnProvisionRate: d.returnProvisionRate, replacementProvisionRate: d.replacementProvisionRate, riskReserveRate: d.riskReserveRate },
    targetMargin: null, minimumMargin: null, // filled from the product's category by A15
    source: 'feed + direct_cost_defaults',
  };
}

export interface ImportStats { seen: number; created: number; updated: number; rejected: number; capped: number; priceChanges: number; errors: { id?: string; reason: string }[] }

function compliance(it: FeedItem, feed: FeedRow) {
  const sc = screenProduct(it.title, it.description, it.category);
  return {
    legal: !sc.flagged, safety: !sc.flagged, licence: true,
    ...(feed.model === 'digital' ? {} : { distributionRights: true }),
    screen: SCREEN_VERSION, flags: sc.categories, source: `feed:${feed.name}`, authorisation: feed.usage_authorisation,
  };
}

const productType = (model: string) => (model === 'digital' ? 'digital' : model === 'software_affiliate' ? 'software' : 'physical');

async function idFor(c: pg.PoolClient, sql: string, args: unknown[]): Promise<string | null> {
  return ((await c.query(sql, args)).rows[0]?.id as string | undefined) ?? null;
}

export async function startBatch(db: pg.Pool, feed: FeedRow, kind: 'feed_csv' | 'feed_xml' | 'feed_json'): Promise<string> {
  return (await db.query(`INSERT INTO import_batches (source, source_kind, feed_id) VALUES ($1,$2,$3) RETURNING id`, [feed.name, kind, feed.id])).rows[0].id;
}

export async function finishBatch(db: pg.Pool, batchId: string, s: ImportStats, status: 'succeeded' | 'failed' | 'partial') {
  await db.query(`UPDATE import_batches SET finished_at=now(), status=$2, rows_seen=$3, rows_created=$4, rows_updated=$5, rows_rejected=$6, errors=$7 WHERE id=$1`,
    [batchId, status, s.seen, s.created, s.updated, s.rejected, JSON.stringify(s.errors.slice(0, 200))]);
}

export async function importFeedItems(db: pg.Pool, feed: FeedRow, items: FeedItem[], batchId: string, stats: ImportStats): Promise<ImportStats> {
  const cap = Number((await db.query(`SELECT value FROM business_targets WHERE key='daily_research_cap'`)).rows[0]?.value ?? 5000);
  let createdToday = Number((await db.query(`SELECT count(*)::int n FROM products WHERE created_at >= date_trunc('day', now()) AND NOT is_synthetic`)).rows[0].n);
  const categories = (await db.query(`SELECT id, slug, lower(name) AS name FROM categories`)).rows as { id: string; slug: string; name: string }[];
  const matchCategory = (path?: string) => {
    if (!path) return null;
    const parts = path.split(/>|\/|\|/).map((x) => x.trim().toLowerCase()).filter(Boolean).reverse();
    for (const p of parts) {
      const hit = categories.find((c) => c.name === p || c.slug === slugify(p));
      if (hit) return hit.id;
    }
    return null;
  };

  const defaults = await costDefaults(db);
  const commission = feed.default_commission_rate == null ? null : Number(feed.default_commission_rate);
  const client = await db.connect();
  try {
    const merchantId = await idFor(client, `SELECT id FROM merchants WHERE lower(name)=lower($1) LIMIT 1`, [feed.merchant_name])
      ?? await idFor(client, `INSERT INTO merchants (name, country_codes) VALUES ($1, ARRAY[$2]::char(2)[]) RETURNING id`, [feed.merchant_name, feed.country_code]);
    for (let i = 0; i < items.length; i += 50) {
      // Small transactions and a yield between them keep the shared web process responsive.
      if (i > 0) await new Promise((r) => setImmediate(r));
      await client.query('BEGIN');
      try {
        for (const it of items.slice(i, i + 50)) {
          stats.seen++;
          const existing = (await client.query(`SELECT id, product_id, price::float price FROM offers WHERE source_merchant=$1 AND source_product_id=$2 AND country_code=$3`,
            [feed.merchant_name, it.sourceProductId, feed.country_code])).rows[0];
          let productId: string | null = existing?.product_id ?? null;
          if (!productId) {
            const key = canonicalKey({ gtin: it.gtin, brand: it.brand, mpn: it.mpn, title: it.title });
            if (key) productId = await idFor(client, `SELECT id FROM products WHERE canonical_key=$1`, [key]);
            if (!productId) {
              if (createdToday >= cap) { stats.capped++; continue; }
              let brandId: string | null = null;
              if (it.brand) {
                const nb = normaliseText(it.brand);
                if (nb) brandId = await idFor(client, `INSERT INTO brands (name, normalised_name) VALUES ($1,$2) ON CONFLICT (normalised_name) DO UPDATE SET name=brands.name RETURNING id`, [it.brand, nb]);
              }
              const slug = `${slugify(it.title).slice(0, 80) || 'product'}-${createHash('sha1').update(`${feed.merchant_name}|${it.sourceProductId}`).digest('hex').slice(0, 8)}`;
              productId = await idFor(client, `INSERT INTO products (canonical_key, slug, title, brand_id, category_id, product_type, description, gtin, mpn, status, compliance, source_category)
                VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,'research',$10,$11) ON CONFLICT (slug) DO UPDATE SET updated_at=now(), source_category=coalesce(products.source_category, EXCLUDED.source_category) RETURNING id`,
                [key, slug, it.title, brandId, matchCategory(it.category), productType(feed.model), it.description ?? null, normaliseGtin(it.gtin), it.mpn ?? null,
                 JSON.stringify(compliance(it, feed)), it.category?.slice(0, 300) ?? null]);
              createdToday++;
              stats.created++;
            } else stats.updated++;
          } else stats.updated++;

          const tracked = feed.links_are_tracked ? it.url : null;
          const direct = DIRECT.includes(feed.model);
          const cb = direct ? costBreakdown(it, defaults, feed.model, feed.source) : null;
          if (existing && it.category) await client.query(`UPDATE products SET source_category=$2 WHERE id=$1 AND source_category IS NULL`, [existing.product_id, it.category.slice(0, 300)]);
          if (existing && direct) {
            // Price is ours (A15); the feed updates cost and stock only.
            await client.query(`UPDATE offers SET cost_breakdown=$2, shipping_price=$3, availability=$4, destination_url=$5, currency_code=$6,
                last_verified_at=now(), import_batch_id=$7, status=CASE WHEN status='stale' THEN 'pending' ELSE status END WHERE id=$1`,
              [existing.id, cb ? JSON.stringify(cb) : null, it.shipping ?? null, it.availability, it.url, it.currency, batchId]);
            if (it.deliveryInfo) await client.query(`UPDATE offers SET delivery_info=$2 WHERE id=$1`, [existing.id, it.deliveryInfo.slice(0, 200)]);
          } else if (existing) {
            await client.query(`UPDATE offers SET price=$2, shipping_price=$3, availability=$4, destination_url=$5, tracked_url=COALESCE($6, tracked_url), currency_code=$7,
                last_verified_at=now(), price_observed_at=now(), import_batch_id=$8, status=CASE WHEN status='stale' THEN 'pending' ELSE status END,
                commission_rate=COALESCE(commission_rate,$9) WHERE id=$1`,
              [existing.id, it.price, it.shipping ?? null, it.availability, it.url, tracked, it.currency, batchId, commission]);
            if (Math.abs(existing.price - it.price) > 1e-9) {
              await client.query(`INSERT INTO price_history (offer_id, price, currency_code, source) VALUES ($1,$2,$3,$4)`, [existing.id, it.price, it.currency, `feed:${feed.name}`]);
              stats.priceChanges++;
            }
          } else {
            const offerId = await idFor(client, `INSERT INTO offers (product_id, model, merchant_id, supplier_id, programme_id, country_code, currency_code, price, shipping_price,
                availability, destination_url, tracked_url, status, source_merchant, source_product_id, source_url, last_verified_at, permitted_usage, import_batch_id,
                cost_breakdown, commission_rate)
              VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10,$11,$12,'pending',$13,$14,$11,now(),$15,$16,$17,$18) RETURNING id`,
              [productId, feed.model, merchantId, feed.supplier_id, feed.programme_id, feed.country_code, it.currency, direct ? 0 : it.price, it.shipping ?? null,
               it.availability, direct ? null : it.url, direct ? null : tracked, feed.merchant_name, it.sourceProductId, feed.usage_authorisation, batchId,
               cb ? JSON.stringify(cb) : null, direct ? null : commission]);
            if (!direct) await client.query(`INSERT INTO price_history (offer_id, price, currency_code, source) VALUES ($1,$2,$3,$4)`, [offerId, it.price, it.currency, `feed:${feed.name}`]);
            if (it.deliveryInfo) await client.query(`UPDATE offers SET delivery_info=$2 WHERE id=$1`, [offerId, it.deliveryInfo.slice(0, 200)]);
          }
          await client.query(`UPDATE products SET description=COALESCE(description,$2), updated_at=now() WHERE id=$1`, [productId, it.description ?? null]);
          // Owner item 3: technical specs, only facts labelled in the supplier's own text (never overwrites a spec already set).
          for (const sp of extractSpecs(it.description))
            await client.query(`INSERT INTO product_specs (product_id, key, value, unit, source) VALUES ($1,$2,$3,$4,'supplier_text') ON CONFLICT DO NOTHING`, [productId, sp.key, sp.value, sp.unit ?? null]);
          if (feed.image_usage_rights && it.imageUrl)
            await client.query(`INSERT INTO product_images (product_id, url, alt_text, usage_rights)
              SELECT $1,$2,$3,$4 WHERE NOT EXISTS (SELECT 1 FROM product_images WHERE product_id=$1)`, [productId, it.imageUrl, it.title.slice(0, 200), feed.image_usage_rights]);
        }
        await client.query('COMMIT');
      } catch (e) {
        await client.query('ROLLBACK');
        stats.errors.push({ reason: `chunk ${i}: ${(e as Error).message.slice(0, 300)}` });
      }
    }
  } finally {
    client.release();
  }
  return stats;
}

/**
 * 29 Dec: a feed is read whole on every run, but only one slice of it is imported. Offers outside the slice kept yesterday's
 * price date and went off sale after 24 hours (UK shop: 68 to 347 items on sale, depending on the hour). Every partner offer
 * this feed already supplied now gets the price, stock and link just read. Nothing new is created here, and our own
 * (supplier) prices are never touched.
 */
export async function refreshKnownOffers(db: pg.Pool, feed: FeedRow, items: FeedItem[]): Promise<{ refreshed: number; priceChanges: number }> {
  const out = { refreshed: 0, priceChanges: 0 };
  if (DIRECT.includes(feed.model)) return out;
  for (let i = 0; i < items.length; i += 1000) {
    if (i > 0) await new Promise((r) => setImmediate(r));
    const part = items.slice(i, i + 1000);
    const r = (await db.query(`WITH read AS (
        SELECT * FROM unnest($4::text[], $5::numeric[], $6::numeric[], $7::text[], $8::text[], $9::text[]) AS t(source_id, price, shipping, availability, url, currency)
      ), known AS (
        SELECT o.id, o.price AS old_price, round(read.price, 2) AS price, read.shipping, read.availability, read.url, read.currency
          FROM read JOIN offers o ON o.source_merchant=$1 AND o.source_product_id=read.source_id AND o.country_code=$2
         WHERE NOT o.is_synthetic AND o.import_batch_id IN (SELECT id FROM import_batches WHERE feed_id=$3)
      ), updated AS (
        UPDATE offers o SET price=k.price, shipping_price=k.shipping, availability=k.availability, destination_url=k.url,
               tracked_url=CASE WHEN $10 THEN k.url ELSE o.tracked_url END, currency_code=k.currency,
               last_verified_at=now(), price_observed_at=now(), status=CASE WHEN o.status='stale' THEN 'pending' ELSE o.status END
          FROM known k WHERE o.id=k.id RETURNING o.id
      ), history AS (
        INSERT INTO price_history (offer_id, price, currency_code, source)
        SELECT id, price, currency, $11 FROM known WHERE price <> old_price RETURNING 1
      ) SELECT (SELECT count(*)::int FROM updated) refreshed, (SELECT count(*)::int FROM history) changes`,
      [feed.merchant_name, feed.country_code, feed.id, part.map((x) => x.sourceProductId), part.map((x) => x.price), part.map((x) => x.shipping ?? null),
       part.map((x) => x.availability), part.map((x) => x.url), part.map((x) => x.currency), feed.links_are_tracked, `feed:${feed.name}`])).rows[0];
    out.refreshed += r.refreshed; out.priceChanges += r.changes;
  }
  return out;
}

/** After a complete pass: offers this feed did not mention since the pass began are no longer offered. */
export async function markUnseenOffersStale(db: pg.Pool, feed: FeedRow, passStartedAt: Date): Promise<number> {
  // Only offers this feed imported: several feeds can share a merchant name (e.g. one Awin advertiser with two feeds).
  const r = await db.query(`UPDATE offers SET status='stale', availability='unknown' WHERE source_merchant=$1 AND country_code=$2 AND status <> 'stale'
    AND (last_verified_at IS NULL OR last_verified_at < $3) AND NOT is_synthetic
    AND import_batch_id IN (SELECT id FROM import_batches WHERE feed_id=$4)`, [feed.merchant_name, feed.country_code, passStartedAt, feed.id]);
  return r.rowCount ?? 0;
}
