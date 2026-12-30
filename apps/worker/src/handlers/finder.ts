/**
 * A62 Product Finder (owner, 17 Dec 2026): "if we don't have the product which users search, one agent should search the
 * product and give it to the product agent to add, and also inform the customer".
 *
 * 1. Demand comes only from real shoppers: on-site searches that returned nothing, and confirmed "find it for me" requests
 *    (shopping_requests) with no match yet.
 * 2. For each wanted product, search CJdropshipping's catalogue for items held in its US warehouse, keep only items whose
 *    name contains every word the shopper used, and add up to 2 per keyword to the account's My Products (daily cap).
 * 3. A06 imports My Products through the usual quality, compliance and pricing gates. Nothing here publishes, orders or pays.
 * 4. A40 emails each shopper whose request now matches a live product (it already watches requests hourly). Shoppers who
 *    only searched are offered "email me when we find it" on the empty search page, which creates such a request.
 * Keywords with no supplier match after 3 tries are left for the owner's daily list (A07).
 */
import { researchDemandKeywords } from './growth-research.js';
import { serviceRequestSql } from '@gacp/core';
import { cjAddToMyProducts, cjSearchProducts } from '@gacp/db';
import type { AgentHandler } from '../context.js';

const STOP = new Set('i me my we need want looking for find a an the to of with and or under below less than within budget around about cheap cheaper best good please some that this which is are can you show me get buy recommend suggest new it one something'.split(' '));
export const gapKeyword = (t: string) => t.toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').split(/\s+/).filter((w) => w && !STOP.has(w) && !/^\d+$/.test(w)).slice(0, 6).join(' ');
/** Every keyword word of 3+ letters must appear in the supplier's product name (singular/plural tolerated). */
export const nameMatches = (keyword: string, name: string) => {
  const n = ` ${name.toLowerCase().replace(/[^a-z0-9]+/g, ' ')} `;
  return keyword.split(' ').filter((w) => w.length >= 3).every((w) => n.includes(` ${w}`) || n.includes(` ${w.replace(/e?s$/, '')}`));
};

/** Everyday US categories that sell year-round (low price, light to ship): sourced when no shopper gap is waiting. */
export const EVERYDAY_DEMAND = ['phone holder', 'phone case', 'charging cable', 'wireless charger', 'earbuds', 'bluetooth speaker', 'led strip lights', 'night light',
  'kitchen gadget', 'silicone utensil', 'vegetable chopper', 'storage organizer', 'makeup brush', 'hair clip', 'nail art', 'jewelry box', 'pet toy', 'dog leash', 'cat toy',
  'yoga mat', 'resistance band', 'water bottle', 'car phone mount', 'car organizer', 'desk organizer', 'laptop stand', 'mouse pad', 'keychain', 'wallet', 'backpack',
  'baby toy', 'kids puzzle', 'christmas ornament', 'gift box', 'scented candle', 'throw blanket', 'heated', 'massager', 'sunglasses', 'watch band',
  // US electronics (owner checklist: earbuds and electronics were missing): accessories CJ ships from US stock
  'power bank', 'smart watch', 'ring light', 'usb hub', 'gaming headset', 'webcam', 'tablet stand', 'mini projector', 'bluetooth tracker', 'portable fan'];

export const productFinder: AgentHandler = async (ctx) => {
  // 1) Collect demand from the last 7 days.
  const searches = (await ctx.db.query(`SELECT query, count(*)::int n FROM search_history WHERE results = 0 AND searched_at > now() - interval '7 days' GROUP BY 1 ORDER BY 2 DESC LIMIT 200`)).rows;
  const requests = (await ctx.db.query(`SELECT terms, count(*)::int n FROM shopping_requests WHERE active AND confirmed_at IS NOT NULL AND emails_sent = 0 AND NOT (${serviceRequestSql()}) GROUP BY 1`)).rows;
  const wanted = new Map<string, { searches: number; requests: number }>();
  for (const s of searches) { const k = gapKeyword(s.query); if (k.length >= 3) { const w = wanted.get(k) ?? { searches: 0, requests: 0 }; w.searches += s.n; wanted.set(k, w); } }
  for (const r of requests) { const k = gapKeyword(r.terms); if (k.length >= 3) { const w = wanted.get(k) ?? { searches: 0, requests: 0 }; w.requests += r.n; wanted.set(k, w); } }
  for (const [k, w] of wanted)
    await ctx.db.query(`INSERT INTO product_gaps (keyword, searches, requests) VALUES ($1,$2,$3)
      ON CONFLICT (keyword) DO UPDATE SET searches=EXCLUDED.searches, requests=EXCLUDED.requests, updated_at=now(),
        status = CASE WHEN product_gaps.status='stocked' THEN 'open' ELSE product_gaps.status END`, [k, w.searches, w.requests]);

  // 2) Gaps the catalogue now covers are closed (A06 imported something, or a feed brought it).
  const stocked = (await ctx.db.query(`UPDATE product_gaps g SET status='stocked', updated_at=now() WHERE g.status IN ('open','added')
      AND EXISTS (SELECT 1 FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active' WHERE p.status='active' AND NOT p.is_synthetic
                   AND (to_tsvector('simple', p.title) @@ plainto_tsquery('simple', g.keyword) OR p.title ILIKE '%' || g.keyword || '%')) RETURNING keyword`)).rows.map((r) => r.keyword);

  // 3) Look for open gaps at the supplier: shopper requests first, then the most searched. CJ allows 1 call a second, so few per run.
  const perRun = Number(ctx.env.PRODUCT_FINDER_PER_RUN ?? 4), dailyCap = Number(ctx.env.PRODUCT_FINDER_DAILY_ADDS ?? 300);
  const addedToday = Number((await ctx.db.query(`SELECT coalesce(sum(cardinality(supplier_added)),0)::int n FROM product_gaps WHERE last_searched_at >= date_trunc('day', now())`)).rows[0].n);
  const todo = (await ctx.db.query(`SELECT keyword, attempts FROM product_gaps WHERE status='open' AND (last_searched_at IS NULL OR last_searched_at < now() - interval '24 hours')
      ORDER BY requests DESC, searches DESC, created_at LIMIT $1`, [perRun])).rows;
  let added = 0, found = 0, notFound = 0; const errors: string[] = []; const handed: string[] = [];
  for (const g of todo) {
    try {
      const hits = (await cjSearchProducts(ctx.env, g.keyword, 'US', 20)).filter((c) => c.sellPrice != null && nameMatches(g.keyword, c.name));
      found += hits.length;
      const ids: string[] = [];
      for (const c of hits.slice(0, 2)) {
        if (addedToday + added >= dailyCap) break;
        await cjAddToMyProducts(ctx.env, c.id); ids.push(c.id); added++;
      }
      const status = ids.length ? 'added' : g.attempts + 1 >= 3 ? 'not_found' : 'open';
      if (ids.length) handed.push(g.keyword); else if (status === 'not_found') notFound++;
      await ctx.db.query(`UPDATE product_gaps SET status=$2, attempts=attempts+1, last_searched_at=now(), supplier_found=$3, supplier_added=supplier_added || $4::text[], last_error=NULL, updated_at=now() WHERE keyword=$1`,
        [g.keyword, status, hits.length, ids]);
    } catch (e) {
      const msg = String((e as Error).message).slice(0, 300); errors.push(`${g.keyword}: ${msg}`);
      await ctx.db.query(`UPDATE product_gaps SET attempts=attempts+1, last_searched_at=now(), last_error=$2, updated_at=now() WHERE keyword=$1`, [g.keyword, msg]);
    }
  }
  // 3b) Owner 17 Dec: "1,000-2,000 marketable products in 7 days ... keep adding daily whatever market asks". With shopper
  // gaps handled first, the rest of this run sources what the market is asking for: A07's hot keywords (site search, Search
  // Console, clicks) and steady US best-selling everyday categories. Only items in CJ's US warehouse, up to $40 cost.
  // 25 Dec: each keyword now carries on where it stopped. Before, it took the same first items every time, so nothing new
  // was added after 22 Dec.
  const trendKw = Number(ctx.env.PRODUCT_FINDER_TREND_PER_RUN ?? 6), perKw = Number(ctx.env.PRODUCT_FINDER_PER_TREND ?? 5);
  const trendCap = Math.min(dailyCap, Number(ctx.env.PRODUCT_FINDER_TREND_DAILY ?? 100)), PAGE = 100, MAX_ADD_CALLS = 15;
  const signals = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='team_signals'`)).rows[0]?.value as { hotKeywords?: { keyword: string }[] } | undefined;
  const seen = ((await ctx.db.query(`SELECT value FROM system_settings WHERE key='a62_trend_sourcing'`)).rows[0]?.value ?? {}) as Record<string, string>;
  // Owner 21 Dec: source across every trade, not a short list. Every physical category on the site (industrial, office,
  // automotive, home, electronics ...) joins the rotation after the live hot keywords; each is searched at most every 3 days.
  const catNames = (await ctx.db.query(`SELECT lower(regexp_replace(name, '[^A-Za-z0-9 ]+', ' ', 'g')) n FROM categories c
      WHERE status='active' AND scoring_profile='physical' AND NOT EXISTS (SELECT 1 FROM categories k WHERE k.parent_id=c.id) ORDER BY name`)).rows
    .map((r) => String(r.n).replace(/\s+/g, ' ').trim());
  const researched = (await researchDemandKeywords(ctx.db).catch(() => [] as string[])).map(gapKeyword); // A63 (owner 21 Dec)
  const pool = [...new Set([...(signals?.hotKeywords ?? []).map((k) => gapKeyword(k.keyword)), ...researched, ...catNames, ...EVERYDAY_DEMAND].filter((k) => k.length >= 3))];
  const due = pool.filter((k) => !seen[k] || Date.parse(seen[k]!) < ctx.now.getTime() - 3 * 86400_000).slice(0, trendKw);
  const today = ctx.now.toISOString().slice(0, 10);
  const progress = ((await ctx.db.query(`SELECT value FROM system_settings WHERE key='a62_trend_progress'`)).rows[0]?.value ?? {}) as { pages?: Record<string, number>; day?: string; added?: number };
  const pages = progress.pages ?? {}, trendBefore = progress.day === today ? progress.added ?? 0 : 0;
  let trendAdded = 0; const trendDone: string[] = [];
  const room = () => trendBefore + trendAdded < trendCap && addedToday + added + trendBefore + trendAdded < dailyCap;
  for (const k of due) {
    if (!room()) break;
    try {
      const page = pages[k] ?? 1;
      const list = await cjSearchProducts(ctx.env, k, 'US', PAGE, page);
      const fits = list.filter((c) => c.sellPrice != null && c.sellPrice <= 40 && nameMatches(k, c.name));
      const have = new Set((await ctx.db.query(`SELECT source_product_id id FROM offers WHERE source_product_id = ANY($1)`, [fits.map((c) => `cj:${c.id}`)])).rows.map((r) => r.id as string));
      const fresh = fits.filter((c) => !have.has(`cj:${c.id}`));
      let got = 0, calls = 0;
      for (const c of fresh) {
        if (got >= perKw || calls >= MAX_ADD_CALLS || !room()) break;
        calls++;
        if ((await cjAddToMyProducts(ctx.env, c.id)) === 'added') { got++; trendAdded++; }
      }
      // Every item of this page was tried: next time the following page, or the first again after the last one.
      if (calls >= fresh.length) pages[k] = list.length < PAGE ? 1 : page + 1;
      seen[k] = ctx.now.toISOString(); trendDone.push(k);
    } catch (e) { errors.push(`${k}: ${String((e as Error).message).slice(0, 200)}`); }
  }
  await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('a62_trend_progress', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
    [JSON.stringify({ pages, day: today, added: trendBefore + trendAdded })]);
  await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('a62_trend_sourcing', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`, [JSON.stringify(seen)]);
  if (trendAdded) handed.push(`market demand: ${trendDone.join(', ')}`);
  // 4) Hand over to the product agent so the new items are imported on its next run, not in 15 minutes.
  if (handed.length) await ctx.enqueueTask('A06', 'run_now', { reason: `A62 added supplier products for: ${handed.join(', ')}` }, `a62-a06-${ctx.now.toISOString().slice(0, 13)}`);
  if (errors.length) await ctx.log('warn', 'supplier search failed for some keywords', { errors });
  const open = (await ctx.db.query(`SELECT status, count(*)::int n FROM product_gaps GROUP BY 1`)).rows;
  const out = { wantedKeywords: wanted.size, searchedNow: todo.length, supplierMatches: found, addedToMyProducts: added, trendKeywordsSearched: trendDone, addedFromMarketDemand: trendAdded, trendAddedToday: trendBefore + trendAdded, trendDailyCap: trendCap, handedToA06: handed, closedAsStocked: stocked,
    gaveUp: notFound, errors: errors.length, gaps: Object.fromEntries(open.map((r) => [r.status, r.n])), dailyAddCap: dailyCap,
    informs: 'A40 emails shoppers whose requests match once A06 publishes the product' };
  await ctx.setState(out);
  return out;
};
