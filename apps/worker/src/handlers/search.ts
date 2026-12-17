/**
 * A28 Search Performance and A24 Keyword Research, from the owner's Google Search Console property.
 * Only real Search Console data; nothing is estimated. Search Console data lags 2-3 days.
 */
import { gscConfig, gscConfigFor, gscQuery, gscSitemaps, gscSubmitSitemap } from '@gacp/db';
import type { AgentHandler } from '../context.js';

const day = (d: Date) => d.toISOString().slice(0, 10);
const daysAgo = (now: Date, n: number) => day(new Date(now.getTime() - n * 86400_000));

const searchPerformanceRun: AgentHandler = async (ctx) => {
  const c = await gscConfigFor(ctx.db, ctx.env);
  if (!c) throw new Error('Search Console not connected: connect it with your Google account in Admin, or set GOOGLE_SEARCH_CONSOLE_CREDENTIALS');
  const rows = await gscQuery(c, { startDate: daysAgo(ctx.now, 30), endDate: daysAgo(ctx.now, 1), dimensions: ['date'] });
  for (const r of rows) await ctx.db.query(`INSERT INTO search_performance_daily (day, clicks, impressions, ctr, position) VALUES ($1,$2,$3,$4,$5)
      ON CONFLICT (day) DO UPDATE SET clicks=EXCLUDED.clicks, impressions=EXCLUDED.impressions, ctr=EXCLUDED.ctr, position=EXCLUDED.position, fetched_at=now()`,
    [r.keys[0], r.clicks, r.impressions, r.ctr, r.position]);
  // Sitemap: submit ours if missing or not read for 3 days; report errors to the owner.
  const site = (ctx.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
  const ours = `${site}/sitemap.xml`;
  const maps = await gscSitemaps(c);
  const mine = maps.find((m) => m.path === ours);
  let submitted = false;
  if (!mine || (!mine.isPending && (!mine.lastDownloaded || Date.parse(mine.lastDownloaded) < ctx.now.getTime() - 3 * 86400_000))) { await gscSubmitSitemap(c, ours); submitted = true; }
  const errors = Number(mine?.errors ?? 0);
  if (errors > 0) await ctx.ownerAction({ kind: 'other', service: 'search console', title: `Sitemap has ${errors} error(s) in Search Console`, reason: `Google reported ${errors} error(s) reading ${ours}.`,
    officialLink: 'https://search.google.com/search-console/sitemaps', recommendedResponse: 'Open Sitemaps in Search Console and send me the error text.', dedupeKey: `a28-sitemap-${day(ctx.now)}` });
  const t = rows.reduce((a, r) => ({ clicks: a.clicks + r.clicks, impressions: a.impressions + r.impressions }), { clicks: 0, impressions: 0 });
  const indexed = mine?.contents?.reduce((n, x) => n + Number(x.indexed ?? 0), 0);
  const submittedUrls = mine?.contents?.reduce((n, x) => n + Number(x.submitted ?? 0), 0);
  return { days: rows.length, clicks30d: t.clicks, impressions30d: t.impressions, sitemap: ours, sitemapSubmittedNow: submitted, sitemapUrls: submittedUrls ?? null, sitemapIndexed: indexed ?? null, sitemapErrors: errors };
};

const keywordResearchRun: AgentHandler = async (ctx) => {
  const c = await gscConfigFor(ctx.db, ctx.env);
  if (!c) throw new Error('Search Console not connected: connect it with your Google account in Admin, or set GOOGLE_SEARCH_CONSOLE_CREDENTIALS');
  const start = daysAgo(ctx.now, 28), end = daysAgo(ctx.now, 1);
  const rows = await gscQuery(c, { startDate: start, endDate: end, dimensions: ['query', 'page'], rowLimit: 5000 });
  const byQuery = new Map<string, { page: string; pageImpr: number; clicks: number; impressions: number; posW: number }>();
  for (const r of rows) {
    const [q, page] = r.keys as [string, string];
    const e = byQuery.get(q) ?? { page, pageImpr: -1, clicks: 0, impressions: 0, posW: 0 };
    if (r.impressions > e.pageImpr) { e.page = page; e.pageImpr = r.impressions; }
    e.clicks += r.clicks; e.impressions += r.impressions; e.posW += r.position * r.impressions;
    byQuery.set(q, e);
  }
  let opps = 0;
  for (const [q, e] of byQuery) {
    const position = e.impressions ? e.posW / e.impressions : 0, ctr = e.impressions ? e.clicks / e.impressions : 0;
    // Page two (8-30): a better page could reach page one. Low CTR on page one: title/description needs work.
    const opportunity = position > 8 && position <= 30 ? 'page_two' : position <= 8 && e.impressions >= 20 && ctr < 0.02 ? 'low_ctr' : null;
    const score = opportunity ? Math.round(e.impressions * (opportunity === 'page_two' ? 1 / Math.max(1, position - 7) : 1 - ctr * 10) * 100) / 100 : null;
    if (opportunity) opps++;
    await ctx.db.query(`INSERT INTO search_queries (query, top_page, clicks, impressions, ctr, position, period_start, period_end, opportunity, opportunity_score)
        VALUES ($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) ON CONFLICT (query) DO UPDATE SET top_page=EXCLUDED.top_page, clicks=EXCLUDED.clicks, impressions=EXCLUDED.impressions,
          ctr=EXCLUDED.ctr, position=EXCLUDED.position, period_start=EXCLUDED.period_start, period_end=EXCLUDED.period_end, opportunity=EXCLUDED.opportunity,
          opportunity_score=EXCLUDED.opportunity_score, updated_at=now()`,
      [q.slice(0, 300), e.page, e.clicks, e.impressions, Math.round(ctr * 10000) / 10000, Math.round(position * 100) / 100, start, end, opportunity, score]);
  }
  const top = (await ctx.db.query(`SELECT query, opportunity, position::float, impressions, top_page FROM search_queries WHERE opportunity IS NOT NULL AND period_end=$1 ORDER BY opportunity_score DESC LIMIT 10`, [end])).rows;
  if (top.length) {
    await ctx.setState({ top, at: ctx.now.toISOString() });
    // Content writing (A25) and internal linking (A27) pick these up when they run.
    await ctx.enqueueTask('A27', 'run_now', { reason: 'keyword opportunities' }, `a24-a27-${day(ctx.now)}`);
  }
  return { queries: byQuery.size, opportunities: opps, top: top.slice(0, 5).map((t) => `${t.query} (${t.opportunity}, pos ${t.position.toFixed(1)}, ${t.impressions} impr.)`), note: byQuery.size ? undefined : 'No search queries yet: a new site takes days to weeks to show impressions.' };
};

/**
 * Search Console has not given the service account access yet (owner step: add it as a user of the property). That is a
 * missing permission, not a broken agent: one owner action a day, and the agent reports "waiting" instead of failing
 * every run (owner saw A24/A28 as failed, 17 Dec). It retries on schedule and works as soon as access is granted.
 */
const NO_ACCESS = /\b(401|403)\b|permission|not (a verified|an owner)|forbidden|does not have/i;
function waitingForAccess(run: AgentHandler): AgentHandler {
  return async (ctx) => {
    try { return await run(ctx); } catch (e) {
      const msg = String((e as Error).message);
      if (!NO_ACCESS.test(msg)) throw e;
      const sa = gscConfig(ctx.env)?.email ?? '';
      const signIn = !!(ctx.env.GOOGLE_OAUTH_CLIENT_ID && ctx.env.GOOGLE_OAUTH_CLIENT_SECRET);
      await ctx.ownerAction({ kind: 'credentials', service: 'search console', title: signIn ? 'Search Console: connect it with your Google account' : 'Search Console: add the BuySense service account as a user',
        reason: `Search Console refused access: ${msg.slice(0, 300)}`, officialLink: 'https://search.google.com/search-console/users',
        recommendedResponse: signIn ? `While signed in to Admin, open ${(ctx.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '')}/api/admin/gsc/oauth/start and click Allow with the Google account that owns the property.`
          : `Search Console → Settings → Users and permissions → Add user: ${sa || 'the service-account email in GOOGLE_SEARCH_CONSOLE_CREDENTIALS'}, permission Full. A24 and A28 start working on their next run.`,
        dedupeKey: `gsc-access:${day(ctx.now)}` });
      return { waiting: 'Search Console access not granted yet (owner action raised)', error: msg.slice(0, 200) };
    }
  };
}
export const searchPerformance = waitingForAccess(searchPerformanceRun);
export const keywordResearch = waitingForAccess(keywordResearchRun);
