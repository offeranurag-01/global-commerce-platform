/**
 * A06 Product Discovery: imports every enabled, owner-registered feed (S8, AC3).
 * Only https feeds the owner registered with a usage authorisation are fetched; no
 * scraping (HR.5). Large feeds are processed in slices (max_rows_per_run) across runs,
 * so it fits the shared-hosting tick budget; when a full pass ends, offers the feed no
 * longer lists are marked stale (AC11).
 */
import { parseFeed, type FeedFormat, type FieldMapping } from '@gacp/core';
import { importFeedItems, markUnseenOffersStale, startBatch, finishBatch, type FeedRow, type ImportStats } from '@gacp/db';
import type { AgentHandler } from '../context.js';

const MAX_BYTES = 50 * 1024 * 1024;

/** Feed URLs may hold `{env:NAME}` for a key that must stay out of the database (AWIN_FEED_KEY or FEED_*). */
export function resolveFeedUrl(url: string, env: Record<string, string | undefined>): string {
  return url.replace(/\{env:([A-Z0-9_]+)\}/g, (_m, name: string) => {
    if (!/^(AWIN_FEED_KEY|FEED_[A-Z0-9_]{1,60})$/.test(name)) throw new Error(`feed URL refers to env ${name}; only AWIN_FEED_KEY or FEED_* are allowed`);
    const v = env[name];
    if (!v) throw new Error(`env ${name} not set`);
    return encodeURIComponent(v);
  });
}

async function fetchFeed(url: string, headerValue: string | undefined): Promise<string> {
  const res = await fetch(url, { headers: { 'User-Agent': 'BuySense-FeedImporter/1.0', ...(headerValue ? { Authorization: headerValue } : {}) }, signal: AbortSignal.timeout(60_000), redirect: 'follow' });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const len = Number(res.headers.get('content-length') ?? 0);
  if (len > MAX_BYTES) throw new Error(`feed too large (${len} bytes); use a smaller or filtered feed`);
  const buf = Buffer.from(await res.arrayBuffer());
  if (buf.length > MAX_BYTES) throw new Error('feed too large');
  if (url.endsWith('.gz') || buf[0] === 0x1f && buf[1] === 0x8b) {
    const { gunzipSync } = await import('node:zlib');
    return gunzipSync(buf).toString('utf8');
  }
  return buf.toString('utf8');
}

export const productDiscovery: AgentHandler = async (ctx) => {
  const feeds = (await ctx.db.query(`SELECT * FROM product_feeds WHERE enabled ORDER BY last_run_at NULLS FIRST`)).rows;
  if (!feeds.length) return { feeds: 0, note: 'no feeds registered (Admin → Feeds)' };
  const deadline = Date.now() + Number(ctx.env.DISCOVERY_BUDGET_MS ?? 60_000);
  const out: Record<string, unknown>[] = [];
  for (const f of feeds) {
    if (Date.now() > deadline) { out.push({ feed: f.name, deferred: true }); continue; }
    const stats: ImportStats = { seen: 0, created: 0, updated: 0, rejected: 0, capped: 0, priceChanges: 0, errors: [] };
    const batchId = await startBatch(ctx.db, f as FeedRow, `feed_${f.format}` as 'feed_csv');
    try {
      const text = await fetchFeed(resolveFeedUrl(f.url, ctx.env), f.auth_header_env ? ctx.env[f.auth_header_env] : undefined);
      const parsed = parseFeed(f.format as FeedFormat, text, { mapping: f.field_mapping as FieldMapping, defaultCurrency: f.default_currency, jsonPath: f.json_path ?? undefined });
      stats.rejected = parsed.rejected.length;
      stats.errors.push(...parsed.rejected.slice(0, 50).map((r) => ({ reason: `row ${r.index}: ${r.reason}` })));
      const startAt = f.resume_offset >= parsed.items.length ? 0 : f.resume_offset;
      const passStart: Date = startAt === 0 ? new Date() : f.pass_started_at ?? new Date();
      const slice = parsed.items.slice(startAt, startAt + f.max_rows_per_run);
      await importFeedItems(ctx.db, f as FeedRow, slice, batchId, stats);
      const next = startAt + slice.length;
      const complete = next >= parsed.items.length;
      const stale = complete && stats.capped === 0 ? await markUnseenOffersStale(ctx.db, f as FeedRow, passStart) : 0;
      await ctx.db.query(`UPDATE product_feeds SET resume_offset=$2, pass_started_at=$3, last_run_at=now(), last_status=$4, last_batch_id=$5 WHERE id=$1`,
        [f.id, complete ? 0 : next, complete ? null : passStart, `ok: ${slice.length} rows${complete ? ', pass complete' : `, continues at ${next}`}`, batchId]);
      await finishBatch(ctx.db, batchId, stats, stats.errors.some((e) => e.reason.startsWith('chunk')) ? 'partial' : 'succeeded');
      out.push({ feed: f.name, rows: slice.length, total: parsed.items.length, ...stats, errors: stats.errors.length, staleMarked: stale });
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
