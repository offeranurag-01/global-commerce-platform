/**
 * A06 Product Discovery: imports every enabled, owner-registered feed (S8, AC3).
 * Only https feeds the owner registered with a usage authorisation are fetched; no
 * scraping (HR.5). Large feeds are processed in slices (max_rows_per_run) across runs,
 * so it fits the shared-hosting tick budget; when a full pass ends, offers the feed no
 * longer lists are marked stale (AC11).
 */
import type pg from 'pg';
import { parseFeed, type FeedFormat, type FeedItem, type FieldMapping } from '@gacp/core';
import { importFeedItems, markUnseenOffersStale, refreshKnownOffers, startBatch, finishBatch, supplierItems, type FeedRow, type ImportStats, type SupplierCode } from '@gacp/db';
import type { AgentHandler } from '../context.js';

/**
 * Shared hosting runs agents inside the web process, so a feed is parsed only when it is small enough
 * not to stall the site or exhaust memory. Larger feeds are skipped with a clear status (use a filtered feed).
 */
const MB = 1024 * 1024;
const limits = (env: Record<string, string | undefined>) => ({
  download: Number(env.FEED_MAX_DOWNLOAD_MB ?? 15) * MB,
  text: Number(env.FEED_MAX_TEXT_MB ?? 25) * MB,
});

/** Feed URLs may hold `{env:NAME}` for a key that must stay out of the database (AWIN_FEED_KEY or FEED_*). */
export function resolveFeedUrl(url: string, env: Record<string, string | undefined>): string {
  return url.replace(/\{env:([A-Z0-9_]+)\}/g, (_m, name: string) => {
    if (!/^(AWIN_FEED_KEY|FEED_[A-Z0-9_]{1,60})$/.test(name)) throw new Error(`feed URL refers to env ${name}; only AWIN_FEED_KEY or FEED_* are allowed`);
    const v = env[name];
    if (!v) throw new Error(`env ${name} not set`);
    return encodeURIComponent(v);
  });
}

async function fetchFeed(url: string, headerValue: string | undefined, lim: { download: number; text: number }): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': 'BuySense-FeedImporter/1.0', ...(headerValue ? { Authorization: headerValue } : {}) }, signal: AbortSignal.timeout(60_000), redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > lim.download) { await res.body?.cancel(); throw new Error(`feed too large (${Math.round(len / MB)} MB download; limit ${lim.download / MB} MB). Use a filtered feed (fewer products/columns)`); }
  // Read with a running cap so a missing content-length cannot exhaust memory.
  const chunks: Uint8Array[] = []; let n = 0;
  for await (const c of res.body as unknown as AsyncIterable<Uint8Array>) {
    n += c.length;
    if (n > lim.download) throw new Error(`feed too large (over ${lim.download / MB} MB download). Use a filtered feed`);
    chunks.push(c);
  }
  const buf = Buffer.concat(chunks);
  let text: string;
  if (url.endsWith('.gz') || buf[0] === 0x1f && buf[1] === 0x8b) {
    const { gunzip } = await import('node:zlib');
    const { promisify } = await import('node:util');
    try { text = (await promisify(gunzip)(buf, { maxOutputLength: lim.text }) as Buffer).toString('utf8'); }
    catch (e) { if ((e as { code?: string }).code === 'ERR_BUFFER_TOO_LARGE' || /maxOutputLength|too large/i.test((e as Error).message)) throw new Error(`feed too large (over ${lim.text / MB} MB unpacked). Use a filtered feed`); throw e; }
  } else text = buf.toString('utf8');
  if (text.length > lim.text) throw new Error(`feed too large (${Math.round(text.length / MB)} MB). Use a filtered feed`);
  return text;
}

/**
 * One store can send several feeds for the same country record: its dollar list and its euro, yen and Canadian lists (28 Dec 2026).
 * Once the store has active offers in the country's own currency from another feed, rows in a foreign currency are left out, and the
 * end of the pass takes the old ones off sale. A store that only has foreign prices keeps them.
 */
async function localPricesOnly(db: pg.Pool, feed: FeedRow, items: FeedItem[]): Promise<FeedItem[]> {
  const currency = (await db.query(`SELECT trim(currency_code) c FROM countries WHERE code=$1`, [feed.country_code])).rows[0]?.c as string | undefined;
  if (!currency || items.every((i) => i.currency === currency)) return items;
  const hasLocal = (await db.query(`SELECT 1 FROM offers o JOIN import_batches b ON b.id=o.import_batch_id
      WHERE o.source_merchant=$1 AND o.country_code=$2 AND o.currency_code=$3 AND o.status='active' AND b.feed_id <> $4 LIMIT 1`,
    [feed.merchant_name, feed.country_code, currency, feed.id])).rowCount;
  return hasLocal ? items.filter((i) => i.currency === currency) : items;
}

export const productDiscovery: AgentHandler = async (ctx) => {
  if (ctx.env.FEEDS_PAUSED === 'true') return { feeds: 0, note: 'FEEDS_PAUSED=true' };
  const lim = limits(ctx.env);
  // Feeds skipped for size are retried only once a day, not every tick.
  // Supplier API feeds (CJdropshipping, Printful, Printify) import only while DROPSHIPPING_ENABLED=true.
  const dropship = !!ctx.flags.DROPSHIPPING_ENABLED; // same parsing as every other flag (true/1/yes/on)
  const feeds = (await ctx.db.query(`SELECT * FROM product_feeds WHERE enabled
      AND ($2 OR source = 'url')
      AND NOT (source <> 'url' AND resume_offset = 0 AND coalesce(last_run_at > now() - interval '6 hours', false)
               AND NOT (coalesce(last_status,'') ~ '^(ok: 0 rows|failed: .*empty product list)' AND last_run_at < now() - interval '30 minutes'))
      AND NOT (coalesce(last_status,'') LIKE 'failed: feed too large%' AND last_run_at > now() - interval '1 day')
    ORDER BY (source = 'url'), last_run_at NULLS FIRST LIMIT $1`, [Number(ctx.env.FEEDS_PER_RUN ?? 2), dropship])).rows;
  if (!feeds.length) return { feeds: 0, note: 'no feeds registered (Admin → Feeds)' };
  const deadline = Date.now() + Number(ctx.env.DISCOVERY_BUDGET_MS ?? 60_000);
  const out: Record<string, unknown>[] = [];
  for (const f of feeds) {
    if (Date.now() > deadline) { out.push({ feed: f.name, deferred: true }); continue; }
    const stats: ImportStats = { seen: 0, created: 0, updated: 0, rejected: 0, capped: 0, priceChanges: 0, errors: [] };
    const batchId = await startBatch(ctx.db, f as FeedRow, `feed_${f.format}` as 'feed_csv');
    try {
      let slice: FeedItem[]; let total: number; let startAt: number; let withdrawn = 0; let rest: FeedItem[] = [];
      if (typeof f.source === 'string' && f.source.startsWith('api:')) {
        // Supplier API: the client returns just this run's slice (each product needs detail + shipping calls).
        startAt = f.resume_offset;
        let page = await supplierItems(f.source.slice(4) as SupplierCode, ctx.env, f.country_code, startAt, f.max_rows_per_run);
        if (startAt > 0 && startAt >= page.total) { startAt = 0; page = await supplierItems(f.source.slice(4) as SupplierCode, ctx.env, f.country_code, 0, f.max_rows_per_run); }
        // 24 Dec: CJ once answered "no products" for an account that holds 261. It counted as a complete pass and took every
        // CJ item off sale. An empty list from a feed that has offers is a failed read: keep the offers, try again in 30 minutes.
        if (page.total === 0 && (await ctx.db.query(`SELECT 1 FROM offers o JOIN import_batches b ON b.id=o.import_batch_id WHERE b.feed_id=$1 LIMIT 1`, [f.id])).rowCount)
          throw new Error(`${f.merchant_name} returned an empty product list, although we have its products; nothing was changed`);
        slice = page.items; total = page.total;
        // Products the supplier no longer sells come off sale now, in every country, not only at the end of the pass.
        if (page.gone?.length) withdrawn = (await ctx.db.query(`UPDATE offers SET status='stale', availability='unknown'
          WHERE source_merchant=$1 AND source_product_id = ANY($2) AND status <> 'stale' AND NOT is_synthetic`, [f.merchant_name, page.gone])).rowCount ?? 0;
      } else {
        const text = await fetchFeed(resolveFeedUrl(f.url, ctx.env), f.auth_header_env ? ctx.env[f.auth_header_env] : undefined, lim);
        await new Promise((r) => setImmediate(r));
        const parsed = parseFeed(f.format as FeedFormat, text, { mapping: f.field_mapping as FieldMapping, defaultCurrency: f.default_currency, country: f.country_code, jsonPath: f.json_path ?? undefined });
        stats.rejected = parsed.rejected.length;
        stats.errors.push(...parsed.rejected.slice(0, 50).map((r) => ({ reason: `row ${r.index}: ${r.reason}` })));
        const local = await localPricesOnly(ctx.db, f as FeedRow, parsed.items);
        if (local.length < parsed.items.length) {
          stats.rejected += parsed.items.length - local.length;
          stats.errors.push({ reason: `${parsed.items.length - local.length} rows priced for another country; ${f.merchant_name} has its own prices for ${f.country_code}` });
        }
        // Large feeds take days at max_rows_per_run per run: import the items shoppers can use first (photo, in stock,
        // under $100), then the rest. A stable sort keeps the same order on every run, so resume offsets stay valid.
        const rank = (it: FeedItem) => (it.imageUrl ? 0 : 2) + (it.availability === 'out_of_stock' ? 2 : 0) + (it.price > 0 && it.price <= 100 ? 0 : 1);
        const items = local.map((it, i) => ({ it, i, r: rank(it) })).sort((a, b) => a.r - b.r || a.i - b.i).map((x) => x.it);
        startAt = f.resume_offset >= items.length ? 0 : f.resume_offset;
        slice = items.slice(startAt, startAt + f.max_rows_per_run); total = items.length;
        rest = [...items.slice(0, startAt), ...items.slice(startAt + f.max_rows_per_run)];
      }
      const passStart: Date = startAt === 0 ? new Date() : f.pass_started_at ?? new Date();
      await importFeedItems(ctx.db, f as FeedRow, slice, batchId, stats);
      const refreshed = await refreshKnownOffers(ctx.db, f as FeedRow, rest);
      stats.priceChanges += refreshed.priceChanges;
      const next = Math.min(startAt + f.max_rows_per_run, total);
      const complete = next >= total;
      const stale = complete && stats.capped === 0 ? await markUnseenOffersStale(ctx.db, f as FeedRow, passStart) : 0;
      await ctx.db.query(`UPDATE product_feeds SET resume_offset=$2, pass_started_at=$3, last_run_at=now(), last_status=$4, last_batch_id=$5 WHERE id=$1`,
        [f.id, complete ? 0 : next, complete ? null : passStart, `ok: ${slice.length} rows${complete ? ', pass complete' : `, continues at ${next}`}`, batchId]);
      await finishBatch(ctx.db, batchId, stats, stats.errors.some((e) => e.reason.startsWith('chunk')) ? 'partial' : 'succeeded');
      out.push({ feed: f.name, rows: slice.length, total, ...stats, errors: stats.errors.length, staleMarked: stale, withdrawn, refreshed: refreshed.refreshed });
    } catch (e) {
      const msg = (e as Error).message.slice(0, 300);
      stats.errors.push({ reason: msg });
      await finishBatch(ctx.db, batchId, stats, 'failed');
      await ctx.db.query(`UPDATE product_feeds SET last_run_at=now(), last_status=$2 WHERE id=$1`, [f.id, `failed: ${msg}`]);
      await ctx.ownerAction({ kind: 'risk', title: `Product feed "${f.name}" failed`, reason: msg, service: 'catalogue', recommendedResponse: 'Check the feed URL and credentials in Admin → Feeds', dedupeKey: `feed-failed:${f.id}:${new Date().toISOString().slice(0, 10)}` });
      out.push({ feed: f.name, error: msg });
    }
  }
  // Newly imported products go to categorisation and validation next (inter-agent tasks)
  if (out.some((o) => Number(o.created) > 0)) { await ctx.enqueueTask('A10', 'run_now', {}, `a10-after-import-${Date.now()}`); }
  return { feeds: feeds.length, results: out };
};
