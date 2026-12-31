/**
 * Cookie-free page-view counts (S25, 15 Dec 2026). The server counts page requests from browsers by day, page, source
 * and country (from the CDN header when present). It stores no IP address, cookie or identifier, so it needs no consent;
 * detailed per-visit analytics stay opt-in on the site. Counts are buffered in memory and written once a minute.
 */
const BOT = /bot|crawl|spider|slurp|preview|facebookexternalhit|embedly|whatsapp|telegram|curl|wget|python|node-fetch|axios|go-http|java\/|headless|lighthouse|pingdom|uptime|monitor|scan/i;
const SKIP = /^\/(api|_next|go|internal|admin|health)(\/|$)|\.[a-z0-9]{2,5}$/i;

export function sourceOf(url, referer, host) {
  const utm = url.searchParams.get('utm_source');
  if (utm) return utm.toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 40) || 'other';
  if (!referer) return 'direct';
  let h; try { h = new URL(referer).hostname.toLowerCase(); } catch { return 'other'; }
  if (host && (h === host || h.endsWith(`.${host}`))) return 'internal';
  for (const [name, re] of [['google', /(^|\.)google\./], ['bing', /(^|\.)bing\.com$/], ['duckduckgo', /duckduckgo\.com$/], ['yahoo', /yahoo\./],
    ['facebook', /(^|\.)(facebook\.com|fb\.com|fb\.me)$/], ['instagram', /instagram\.com$/], ['pinterest', /pinterest\./], ['reddit', /reddit\.com$/],
    ['x', /(^|\.)(t\.co|x\.com|twitter\.com)$/], ['chatgpt', /chatgpt\.com$|openai\.com$/], ['perplexity', /perplexity\.ai$/]]) if (re.test(h)) return name;
  return h.replace(/^www\./, '').slice(0, 60);
}

import { alignedEvery } from './aligned.mjs';

/** The link's utm_campaign tag, cleaned to [a-z0-9_.-] and 60 characters, or null. */
export function campaignOf(url) {
  const c = (url.searchParams.get('utm_campaign') ?? '').toLowerCase().replace(/[^a-z0-9_.-]/g, '').slice(0, 60);
  return c || null;
}

// 24 Dec: counts are written on the quarter hours (30 s after :00/:15/:30/:45, with the agents' window) instead of every
// minute, so a visit no longer wakes the database on its own. PAGEVIEW_FLUSH_MINUTES changes it; the buffer is also
// written at shutdown, so a deploy loses nothing.
export function pageViewCounter(db, { host = 'buysense.online', flushMs = Math.max(1, Number(process.env.PAGEVIEW_FLUSH_MINUTES ?? 15)) * 60_000, offsetMs = 30_000 } = {}) {
  let buf = new Map(); let camp = new Map();
  const flush = async () => {
    // 24 Dec 2026: visits from tagged links, by campaign and source, for the owner's 75 campaigns.
    const crow = [...camp.entries()]; camp = new Map();
    for (const [k, views] of crow) {
      const [day, campaign, source, path] = JSON.parse(k);
      await db.query(`INSERT INTO page_views_campaign_daily (day, campaign, source, path, views) VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (day, campaign, source, path) DO UPDATE SET views = page_views_campaign_daily.views + EXCLUDED.views`, [day, campaign, source, path, views])
        .catch((e) => console.error('[pageviews]', e.message));
    }
    if (!buf.size) return;
    const rows = [...buf.entries()]; buf = new Map();
    for (const [k, views] of rows) {
      const [day, path, source, country] = JSON.parse(k);
      await db.query(`INSERT INTO page_views_daily (day, path, source, country_code, views) VALUES ($1,$2,$3,$4,$5)
          ON CONFLICT (day, path, source, country_code) DO UPDATE SET views = page_views_daily.views + EXCLUDED.views`, [day, path, source, country, views])
        .catch((e) => console.error('[pageviews]', e.message));
    }
  };
  const timer = alignedEvery(flushMs, offsetMs, flush);
  const middleware = (req, _res, next) => {
    try {
      if (req.method === 'GET' && !SKIP.test(req.path) && (req.get('accept') ?? '').includes('text/html') && !BOT.test(req.get('user-agent') ?? '') && !/(?:^|;\s*)bs_team=1(?:;|$)/.test(req.get('cookie') ?? '')
          && req.get('purpose') !== 'prefetch' && req.get('sec-purpose') !== 'prefetch' && !req.get('rsc') && !req.get('next-router-prefetch')) {
        const url = new URL(req.originalUrl, 'https://x');
        const path = (req.path.replace(/\/+$/, '') || '/').slice(0, 200);
        const country = String(req.get('cf-ipcountry') ?? req.get('x-country-code') ?? '').toUpperCase().slice(0, 2);
        const k = JSON.stringify([new Date().toISOString().slice(0, 10), path, sourceOf(url, req.get('referer'), host), /^[A-Z]{2}$/.test(country) ? country : '']);
        buf.set(k, (buf.get(k) ?? 0) + 1);
        const c = campaignOf(url);
        if (c) { const ck = JSON.stringify([JSON.parse(k)[0], c, JSON.parse(k)[2], path]); camp.set(ck, (camp.get(ck) ?? 0) + 1); }
      }
    } catch { /* never block a page for counting */ }
    next();
  };
  return { middleware, flush, stop: () => timer.stop() };
}
