/**
 * Marketing agents (owner decision 14 Dec 2026: "active all marketing agents", paid budget Rs 100/day).
 * Rules kept in code:
 * - Agents only DRAFT. A post, email campaign or ad goes out only after the owner approves it in Admin -> Marketing.
 * - Email goes only to addresses that confirmed a double opt-in and have not opted out; every email has one-click unsubscribe.
 * - Paid ads: hard daily cap from budgets.paid_ads_daily_inr, checked hourly against Meta's reported spend; at the cap
 *   every campaign we created is paused. No language model touches budgets or spending.
 * - Posts disclose affiliate links. Content is built from our own catalogue data only (no invented claims or reviews).
 */
import { randomUUID } from 'node:crypto';
import {
  socialConfig, adsConfigured, publishFacebook, publishInstagram, publishPinterest, publishFacebookVideo, startInstagramReel, finishInstagramReel, adAccountInfo, adInsightsToday, setAdStatus, createTrafficAd, sendMail, sendOwnerOutbox, sendOpportunityIssue,
} from '@gacp/db';
import { allowedAdSpend, screenProduct, selectPaymentProvider } from '@gacp/core';
import type { AgentContext, AgentHandler } from '../context.js';
import { readSignals, marketOfTheDay } from './signals.js';
import { demandFocus } from './demand-topics.js';
export { marketOfTheDay } from './signals.js';
/** Words that mark a test, note or placeholder rather than a product group (30 Dec 2026). */
export const NOT_A_PRODUCT = /\b(?:test|ignore|internal|dummy|placeholder|todo|xxx|asdf)\b/i;

const site = (ctx: AgentContext) => (ctx.env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
/**
 * Instagram captions can't hold clickable links, so the post's link is shown as text. 24 Dec 2026 (traffic thread): it used to
 * show only the home page, which dropped the campaign tag (utm_campaign), so campaign visits could not be counted. Now the
 * caption shows the post's own page and tags, without "https://", and falls back to the home page for links elsewhere.
 */
export function instagramLinkText(link: string | undefined, home: string): string {
  if (!link) return home.replace(/^https?:\/\//, '');
  try { const u = new URL(link); const h = new URL(home);
    if (u.hostname !== h.hostname) return home.replace(/^https?:\/\//, '');
    return `${u.hostname}${u.pathname === '/' ? '' : u.pathname}${u.search}`; } catch { return home.replace(/^https?:\/\//, ''); }
}
/** 29 Dec 2026 (traffic thread: 0 of 42 form openings came from FB or IG): Instagram points to the bio, where the owner keeps
 * the request and supplier links, and still shows the post's tagged page as text. */
export function instagramCaption(text: string, link: string | undefined, home: string): string {
  const bio = `Link in bio 👆 (${instagramLinkText(link, home)})`;
  if (!link || !text.includes(link)) return `${text}\n${bio}`;
  // 30 Dec 2026 (gap check): "Manufacturers register here: <link>" went out as "register here: " with nothing after it.
  const at = text.indexOf(link);
  if (/:[ \t]*$/.test(text.slice(0, at))) return text.replace(link, () => bio);
  return `${text.replace(link, '')}\n${bio}`;
}
/** 29 Dec 2026: a Facebook video (reel) has no link field, so its tagged link goes into the description, where it is clickable. */
export function facebookVideoText(text: string, link: string | undefined): string {
  return link && /^https:\/\//.test(link) && !text.includes(link) ? `${text}\n${link}` : text;
}
const day = (d: Date) => d.toISOString().slice(0, 10);
/**
 * Meta blocks API access when Facebook puts the developer account through a checkpoint ("Account confirmation needed",
 * subcode 5258005, 16 Dec). That is an owner step, not a bad post or ad: raise one owner action a day, keep work queued,
 * record it for the A60 email, and resume by itself once Meta answers again (traffic thread, 17 Dec).
 */
export const META_BLOCKED = /API access blocked|5258005|checkpoint|unusual activity/i;
async function metaBlocked(ctx: AgentContext, msg: string) {
  await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('meta_blocked', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value = jsonb_build_object('since', coalesce(system_settings.value->>'since', EXCLUDED.value->>'since'), 'at', EXCLUDED.value->>'at', 'error', EXCLUDED.value->>'error', 'agent', EXCLUDED.value->>'agent')`,
    [JSON.stringify({ since: ctx.now.toISOString(), at: ctx.now.toISOString(), error: msg.slice(0, 300), agent: ctx.agent.code })]);
  await ctx.ownerAction({ kind: 'credentials', service: 'meta', urgency: 'urgent', title: 'Meta API blocked: Facebook asks you to confirm your account',
    reason: `Facebook and Instagram posts and the ads agent are on hold. Meta answers: ${msg.slice(0, 400)}`,
    recommendedResponse: 'On your laptop open developers.facebook.com (and facebook.com) with the account that owns the BuySense apps and complete "Account confirmation needed". The agents retry every hour and resume by themselves; running ads keep their own daily budget meanwhile.',
    dedupeKey: `meta-blocked:${day(ctx.now)}` });
}
async function metaOk(ctx: AgentContext) {
  await ctx.db.query(`DELETE FROM system_settings WHERE key='meta_blocked'`);
  // 24 Dec (23 Dec report still showed "Meta API blocked" as urgent after posting worked again): a successful Meta call closes
  // the open "blocked" owner actions too, not only the setting.
  await ctx.db.query(`UPDATE owner_actions SET status='done', resolved_at=now() WHERE dedupe_key LIKE 'meta-blocked:%' AND status IN ('open','in_progress')`);
}
const utm = (url: string, source: string, medium: string, campaign: string) => `${url}?utm_source=${source}&utm_medium=${medium}&utm_campaign=${campaign}`;
const money = (n: number, cur: string) => `${cur} ${n.toFixed(2)}`;
const DISCLOSURE = 'Affiliate link: BuySense may earn a commission at no extra cost to you. #ad';

/** Products worth promoting: featured first (A61), in stock, with an image; nothing promoted in the last 30 days. */
async function promotable(ctx: AgentContext, limit: number, country?: string) {
  // Owner 21 Dec: promotion covers every trade and category, never the same 2-3 items. Candidates are spread one per
  // category, categories posted least in the last 7 days first; the usual ranking decides within a category.
  const rows = (await ctx.db.query(`SELECT p.id, p.slug, p.title, p.deal_pct::float deal, p.category_id,
        (SELECT url FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order LIMIT 1) image,
        o.price::float price, o.currency_code cur, o.model, o.country_code, o.delivery_info, coalesce(m.name, o.source_merchant) merchant,
        (coalesce(p.compliance->>'legal','true') = 'true' AND coalesce(p.compliance->>'safety','true') = 'true') legal_ok
      FROM products p
      JOIN LATERAL (SELECT * FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.availability='in_stock' AND o.price > 0
                     AND ($2::char(2) IS NULL OR o.country_code=$2)
                     -- Owner's checklist 1: promote only purchase-ready items. Own items only once real checkout is live;
                     -- partner items only with a working link.
                     AND (o.model NOT IN ('dropship','print_on_demand','digital') OR $4)
                     AND (o.model NOT IN ('affiliate','software_affiliate') OR coalesce(o.tracked_url, o.destination_url) IS NOT NULL)
                   ORDER BY o.price LIMIT 1) o ON true
      LEFT JOIN merchants m ON m.id=o.merchant_id
      WHERE p.status='active' AND NOT p.is_synthetic AND p.merged_into IS NULL
        AND NOT EXISTS (SELECT 1 FROM social_posts s WHERE s.product_id=p.id AND s.created_at > now() - interval '30 days')
        AND NOT EXISTS (SELECT 1 FROM campaigns c WHERE c.payload->>'productId' = p.id::text AND c.created_at > now() - interval '30 days')
      -- Own products (we sell and ship them) first once shoppers can pay for real (traffic thread 16 Dec, $5k push); then hot categories.
      ORDER BY ($4 AND o.model IN ('dropship','print_on_demand')) DESC,
        ($4 AND o.model IN ('dropship','print_on_demand') AND o.currency_code='USD' AND o.price <= 25) DESC, (p.category_id = ANY($3::uuid[])) DESC, p.featured_rank NULLS LAST, p.deal_pct DESC NULLS LAST, p.published_at DESC NULLS LAST LIMIT $1`, [Math.max(limit * 10, 40), country ?? null, (await readSignals(ctx.db)).hotCategoryIds,
        selectPaymentProvider((country ?? ctx.env.DEFAULT_MARKET ?? 'US').toUpperCase(), ctx.flags, ctx.env).mode === 'live'])).rows;
  const recent = new Map<string, number>((await ctx.db.query(`SELECT p.category_id::text c, count(*)::int n FROM social_posts s JOIN products p ON p.id=s.product_id
      WHERE s.created_at > now() - interval '7 days' AND p.category_id IS NOT NULL GROUP BY 1`)).rows.map((r) => [r.c, r.n]));
  return spreadByCategory(rows, recent, limit);
}
/** One item per category in turn (least-posted categories first), keeping each category's own order. Exported for tests. */
export function spreadByCategory<T extends { category_id?: string | null }>(rows: T[], recentPosts: Map<string, number>, limit: number): T[] {
  const groups = new Map<string, T[]>();
  rows.forEach((r) => { const k = String(r.category_id ?? 'none'); (groups.get(k) ?? groups.set(k, []).get(k)!).push(r); });
  const order = [...groups.keys()].map((k, i) => ({ k, i, n: recentPosts.get(k) ?? 0 })).sort((a, b) => a.n - b.n || a.i - b.i).map((x) => x.k);
  const out: T[] = [];
  for (let round = 0; out.length < limit; round++) {
    let added = false;
    for (const k of order) { const r = groups.get(k)![round]; if (r) { out.push(r); added = true; if (out.length >= limit) break; } }
    if (!added) break;
  }
  return out;
}
/**
 * Christmas push (15 Dec 2026, goal: first US sale). Until CHRISTMAS_PROMO_UNTIL (default 23 Dec, 'off' disables),
 * A30 and A39 prefer US partner offers under $50 (Amazon US first, then Awin), because the partner store shows a
 * delivery date at checkout. Dropship/POD items are left out: we hold no warehouse or delivery-date data for them,
 * so we can't promise arrival before Christmas. With no such candidates the normal selection runs.
 */
export const XMAS_COLLECTIONS = [
  { slug: 'gifts-under-50', title: 'Christmas gifts under $50', max: 50 },
  { slug: 'stocking-stuffers-under-25', title: 'Stocking stuffers under $25', max: 25 },
];
/**
 * Owner 23 Dec 2026 9:53 AM IST ("Let's stop those posts"): no Christmas or New Year posts. Seasonal copy, the Christmas
 * push, the New Year ad focus and /christmas + /new-year page posts run only when SEASONAL_POSTS=on.
 */
export function seasonalPosts(ctx: AgentContext): boolean { return (ctx.env.SEASONAL_POSTS ?? 'off').toLowerCase() === 'on'; }
/**
 * Owner 23 Dec 2026 9:53 AM IST: "Instead post about our business tools / And also that we can find buyers or sellers within
 * 24-48 hours". Automatic product posts (and product buying-guide posts) are paused; A30 posts business pages instead, up to
 * SOCIAL_DAILY_PRODUCTS a day. SOCIAL_PRODUCT_POSTS=on brings product posts back.
 */
export function productPosts(ctx: AgentContext): boolean { return (ctx.env.SOCIAL_PRODUCT_POSTS ?? 'off').toLowerCase() === 'on'; }
export function christmasPromo(ctx: AgentContext): boolean {
  if (!seasonalPosts(ctx)) return false;
  const until = ctx.env.CHRISTMAS_PROMO_UNTIL ?? '2026-12-23T00:00:00Z';
  if (until === 'off') return false;
  const d = new Date(until); return !Number.isNaN(d.getTime()) && ctx.now < d;
}
async function christmasPicks(ctx: AgentContext, limit: number, maxPrice = 50, skipRecentlyPosted = true) {
  return (await ctx.db.query(`SELECT p.id, p.slug, p.title, p.deal_pct::float deal,
        (SELECT url FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order LIMIT 1) image,
        o.price::float price, o.currency_code cur, o.model, o.country_code, coalesce(m.name, o.source_merchant) merchant, o.network_rank,
        (coalesce(p.compliance->>'legal','true') = 'true' AND coalesce(p.compliance->>'safety','true') = 'true') legal_ok
      FROM products p
      JOIN LATERAL (SELECT o.*, CASE WHEN ap.name ILIKE '%amazon%' OR o.source_merchant ILIKE '%amazon%' THEN 0
                                     WHEN ap.name ILIKE '%awin%' OR o.source_merchant ILIKE '%awin%' THEN 1 ELSE 2 END network_rank
                     FROM offers o LEFT JOIN affiliate_programmes ap ON ap.id=o.programme_id
                     WHERE o.product_id=p.id AND o.status='active' AND o.availability='in_stock' AND o.price > 0 AND o.price <= $2
                       AND o.country_code='US' AND o.currency_code='USD' AND o.model IN ('affiliate','software_affiliate')
                     ORDER BY network_rank, o.price LIMIT 1) o ON true
      LEFT JOIN merchants m ON m.id=o.merchant_id
      WHERE p.status='active' AND NOT p.is_synthetic AND p.merged_into IS NULL
        AND EXISTS (SELECT 1 FROM product_images i WHERE i.product_id=p.id)
        AND (NOT $3 OR NOT EXISTS (SELECT 1 FROM social_posts s WHERE s.product_id=p.id AND s.created_at > now() - interval '30 days'))
      ORDER BY o.network_rank, (p.category_id = ANY($4::uuid[])) DESC, p.featured_rank NULLS LAST, p.deal_pct DESC NULLS LAST, o.price LIMIT $1`, [limit, maxPrice, skipRecentlyPosted, (await readSignals(ctx.db)).hotCategoryIds])).rows
    .filter((p) => p.legal_ok && !screenProduct(p.title).flagged);
}
/**
 * One post a day for the newest content page not yet shared: buying guides, Christmas/New Year collections and A25 articles
 * (traffic thread, 15 Dec: "posts should also link to new guide pages"). Pages come from our own sitemap and articles table;
 * the title and image come from the page's own <title> and og:image, falling back to the brand image.
 */
/**
 * 30 Dec 2026 (gap check, row 39; owner 28 Dec: whole world, all trades, products and services). The market list starts with food, so
 * every post named only food ("rice, spices, fresh vegetables and fruit") and a buyer took us for a food company. One market-list
 * entry is now followed by one product and one service from other trades, different each day. They are examples, never "buyers want".
 */
const EXAMPLE_PRODUCTS = ['pumps and motors', 'packaging material', 'office furniture', 'steel and aluminium', 'uniforms and workwear', 'laboratory equipment', 'solar panels and cables', 'spare parts', 'printing paper'];
const EXAMPLE_SERVICES = ['product testing', 'freight forwarding', 'website design', 'machine repair', 'warehousing', 'printing', 'software development'];
export function tradeExamples(first: string, now: Date): string {
  const d = Math.floor(now.getTime() / 86400_000);
  return [first, EXAMPLE_PRODUCTS[d % EXAMPLE_PRODUCTS.length], EXAMPLE_SERVICES[d % EXAMPLE_SERVICES.length]].join(', ');
}
/** Business pages A30 rotates through (owner's divisions plan, 17 Dec). Copy states only what the pages offer. */
const B2B_PAGES = [
  // Owner 23 Dec: "we can find buyers or sellers within 24-48 hours". Buyers only for now; every request reaches the owner at once via A18.
  { path: '/rfq/new', everyHours: 46, campaign: 'a30-b2b-find', image: '/ads/buyer-1080.png', title: 'Need a supplier? Results within 24-48 hours',
    text: 'Looking for a supplier for anything: raw materials, machinery, parts, packaging, consumer goods, software or services?\nPost your requirement free. We start searching suppliers worldwide right away and send you what we have found within 24-48 hours. You decide; no obligation.' },
  // Sellers get no time promise until the divisions thread's 48-hour seller reply is live (coordinator 23 Dec).
  { path: '/supplier', everyHours: 46, campaign: 'a30-b2b-supplier', image: '/ads/supplier-1080.png', title: 'Sell to business buyers worldwide',
    text: 'Manufacturers, exporters, wholesalers and service providers anywhere in the world: register free and tell us what you sell.\nWhen a buyer request matches, we send it to you. No listing fee; any fee is agreed with you in writing before a deal.' },
  { path: '/rfq/analyse', everyHours: 70, campaign: 'a30-rfq', image: '/og-image-1200x630.png', title: 'Compare supplier quotes for free',
    text: 'Buying for your business? Paste 2-5 supplier quotes and see the total-cost maths (unit price, shipping, duties, fees) and the best offer.\nFree, and your quotes are not stored.' },
  // Owner 21 Dec: lead with "post any requirement, get quotes" for every trade, so this page comes round every 2 days.
  { path: '/business', everyHours: 46, campaign: 'a30-b2b-business', image: '/ads/buyer-1080.png', title: 'Post what you need. Compare quotes.',
    text: 'Need anything for your business? Machinery, raw materials, industrial parts, software, AI tools, services or consumer goods: post the requirement, quantity, deadline and max price, then compare supplier quotes side by side on total cost, delivery, warranty and payment terms.\nFree to use.' },
  { path: '/developers', everyHours: 94, campaign: 'a30-b2b-developers', image: '/og-image-1200x630.png', title: 'Product and quote data for apps and AI agents',
    text: 'Building an app or AI agent that shops or buys? Use the BuySense API and MCP server: product search, price comparison and quotation analysis.\nCreate your own key and start free. Agent checkout is still in development.' },
  { path: '/ai', everyHours: 94, campaign: 'a30-b2b-ai', image: '/og-image-1200x630.png', title: 'Your personal purchasing assistant',
    text: 'An AI assistant that finds, compares and plans purchases within your budget. You always decide and pay.\nFree tier live now.' },
  // Traffic thread 18 Dec 2026: new live pages join the rotation.
  { path: '/watch', everyHours: 94, campaign: 'a30-watch', image: '/og-image-1200x630.png', title: 'Get emailed when the right offer appears',
    text: 'Tell BuySense the product, your maximum price, brand and delivery country. We check partner stores every hour and email you when a matching offer appears.\nFree.' },
  { path: '/widgets', everyHours: 94, campaign: 'a30-widgets', image: '/og-image-1200x630.png', title: 'Free shopping widgets for your website',
    text: 'Run a blog or website? Add free BuySense widgets: price comparison, product picks, a budget calculator, a supplier quote calculator and Price Watch sign-up.\nCopy, paste, done.' },
];
async function pagePost(ctx: AgentContext, auto: boolean, maxPerDay = 1): Promise<number> {
  const done = Number((await ctx.db.query(`SELECT count(DISTINCT content->>'page') n FROM social_posts WHERE created_by='A30' AND content ? 'page' AND created_at > now() - interval '20 hours'`)).rows[0].n);
  if (done >= maxPerDay) return 0;
  const productsOn = productPosts(ctx);
  const base = site(ctx);
  const paths: string[] = (await ctx.db.query(`SELECT '/articles/' || slug p FROM articles WHERE status='published' AND published_at > now() - interval '30 days' ORDER BY published_at DESC LIMIT 10`)).rows.map((r) => r.p);
  try {
    const xml = await (await fetch(`${base}/sitemap.xml`, { signal: AbortSignal.timeout(10_000) })).text();
    // Newest first: pages with the latest <lastmod> (a new guide's review date) are shared before older ones.
    const found: { u: string; t: number }[] = [];
    for (const m of xml.matchAll(/<url>([\s\S]*?)<\/url>/g)) {
      const loc = m[1]!.match(/<loc>([^<]+)<\/loc>/)?.[1]; if (!loc) continue;
      const u = loc.replace(base, '');
      const t = Date.parse(m[1]!.match(/<lastmod>([^<]+)<\/lastmod>/)?.[1] ?? '') || 0;
      if ((seasonalPosts(ctx) ? /^\/(guides|christmas|new-year)\/[a-z0-9-]+$/ : /^\/guides\/[a-z0-9-]+$/).test(u) && !paths.includes(u)) found.push({ u, t });
    }
    paths.push(...found.sort((a, b) => b.t - a.t).map((f) => f.u));
  } catch { /* the sitemap is best-effort; articles still work */ }
  // Owner 17 Dec ("promotion should be according to our new plan", worldwide buyers and suppliers): the day's page post rotates
  // through the business pages before guides; the quote tool (item 7) every 3 days, the others every 4. Worldwide copy, no numbers.
  const recent = new Map((await ctx.db.query(`SELECT content->>'page' p, max(created_at) t FROM social_posts WHERE created_by='A30' AND content->>'page' = ANY($1) GROUP BY 1`,
    [B2B_PAGES.map((b) => b.path)])).rows.map((r) => [r.p, new Date(r.t).getTime()]));
  const due = B2B_PAGES.filter((b) => (recent.get(b.path) ?? 0) < ctx.now.getTime() - b.everyHours * (productsOn ? 1 : 0.5) * 3600_000)
    .sort((a, b) => (recent.get(a.path) ?? 0) - (recent.get(b.path) ?? 0))[0];
  // 30 Dec (plants thread found the 27 Dec post): even a market-list entry that reads like a test or a note never becomes an example.
  // 24 Dec (agents as one team; traffic thread): the buyer posts name product groups the team is sourcing. 27 Dec: only the
  // Admin market list (demand_focus, set by the owner and coordinator), never what a buyer typed: buyer requests are private, and
  // on 25-27 Dec our own test request ("test - internal form check, ignore") reached Facebook and Instagram this way.
  const market = due ? (await demandFocus(ctx.db)).filter((t) => t.length <= 40 && /^[\p{L} &,'-]+$/u.test(t) && !NOT_A_PRODUCT.test(t) && !screenProduct(t).flagged)
    .map((t) => t.toLowerCase()) : [];
  const examples = market.length ? tradeExamples(market[0]!, ctx.now) : '';
  if (due) {
    let n = 0;
    for (const platform of await draftPlatforms(ctx)) {
      const link = utm(`${base}${due.path}`, platform, 'social', due.campaign);
      const text = `${due.text}${examples && (due.path === '/rfq/new' || due.path === '/business') ? `\nFor example: ${examples}, or anything else your business buys.` : ''}\n${link}\n#b2b #suppliers #wholesale #procurement`;
      await ctx.db.query(`INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at) VALUES ($1,NULL,$2,false,'A30',$3,$4)`,
        [platform, JSON.stringify({ text, link, title: due.title, imageUrl: `${base}${due.image}`, page: due.path }), auto ? 'approved' : 'draft', auto ? ctx.now : null]);
      n++;
    }
    if (n) return n;
  }
  if (!productsOn) return 0; // business pages only while product posts are paused (guides are product buying guides)
  const posted = new Set((await ctx.db.query(`SELECT content->>'page' p FROM social_posts WHERE content ? 'page' AND created_at > now() - interval '30 days'`)).rows.map((r) => r.p));
  const path = paths.find((x) => !posted.has(x) && !B2B_PAGES.some((b) => b.path === x));
  if (!path) return 0;
  let title = path.split('/').pop()!.replace(/-/g, ' ').replace(/^./, (c) => c.toUpperCase());
  let image = `${base}/og-image-1200x630.png`;
  try {
    const html = (await (await fetch(`${base}${path}`, { signal: AbortSignal.timeout(10_000) })).text()).slice(0, 200_000);
    const t = html.match(/<title[^>]*>([^<]{5,140})<\/title>/i)?.[1]; if (t) title = t.replace(/\s*[|·–-]\s*BuySense\s*$/i, '').replace(/&amp;/g, '&').replace(/&#x27;|&#39;/g, "'").trim();
    const og = html.match(/<meta[^>]+property="og:image"[^>]+content="([^"]+)"/i)?.[1]; if (og && /^https:\/\//.test(og)) image = og.replace(/&amp;/g, '&');
  } catch { /* keep the fallbacks */ }
  let n = 0;
  for (const platform of await draftPlatforms(ctx)) {
    const link = utm(`${base}${path}`, platform, 'social', 'a30-page');
    const text = `${title}\nOur latest guide on BuySense: real prices from stores we compare every day.\n${link}\n${DISCLOSURE}`;
    await ctx.db.query(`INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at) VALUES ($1,NULL,$2,true,'A30',$3,$4)`,
      [platform, JSON.stringify({ text, link, title, imageUrl: image, page: path }), auto ? 'approved' : 'draft', auto ? ctx.now : null]);
    n++;
  }
  return n;
}
/** Platforms A30 drafts for. A paused publisher gets no drafts (16 Dec: Pinterest app still on Trial access, no write scopes, so pins only failed). */
async function draftPlatforms(ctx: AgentContext): Promise<('facebook' | 'instagram' | 'pinterest')[]> {
  const paused = new Set((await ctx.db.query(`SELECT code FROM agent_definitions WHERE code IN ('A33','A34') AND paused`)).rows.map((r) => r.code));
  return [...(paused.has('A33') ? [] : ['facebook', 'instagram'] as const), ...(paused.has('A34') ? [] : ['pinterest'] as const)];
}
const affiliate = (model: string) => model === 'affiliate' || model === 'software_affiliate';
function copy(ctx: AgentContext, p: Record<string, any>, platform: string, focus?: { campaign: string; delivery: string }) {
  const link = utm(`${site(ctx)}/p/${p.slug}`, platform, 'social', focus?.campaign ?? 'a30');
  const deal = p.deal && p.deal >= 5 ? ` Now ${Math.round(p.deal)}% below its highest price in the last 30 days.` : '';
  const own = p.model === 'dropship' || p.model === 'print_on_demand';
  // Own (dropship/POD) items: honest timing, never "by Christmas" (supplier delivery is usually 7-15 days). Traffic thread 16 Dec.
  const ship = own ? ` Delivery: ${focus && !p.delivery_info ? focus.delivery.replace(/\.$/, '') : p.delivery_info ? String(p.delivery_info).replace(/\.$/, '').slice(0, 120) : 'estimate shown on the product page before you pay'}.` : '';
  const seasonal = seasonalPosts(ctx);
  const angle = focus && seasonal ? 'A New Year treat' : own ? (seasonal && Math.floor(ctx.now.getTime() / 86400_000) % 2 ? 'A New Year gift' : 'Treat yourself') : '';
  const text = own ? `${angle}: ${p.title}\n${money(p.price, p.cur)}, sold and shipped by BuySense.${ship} Order on BuySense.`
    : `${p.title}\n${money(p.price, p.cur)} at ${p.merchant ?? 'the seller'}.${deal} Compare offers and price history on BuySense.`;
  return { link, text: affiliate(p.model) ? `${text}\n${DISCLOSURE}` : text };
}

/** A30 Social Media Manager: daily drafts for approval (works without any platform token: the owner can post them by hand). */
export const socialManager: AgentHandler = async (ctx) => {
  const expired = await ctx.db.query(`UPDATE social_posts SET status='cancelled', error='expired: not approved within 3 days' WHERE status='draft' AND created_at < now() - interval '3 days'`);
  const perDay = Math.max(0, Math.min(5, Number(ctx.env.SOCIAL_DAILY_PRODUCTS ?? 3)));
  const already = Number((await ctx.db.query(`SELECT count(DISTINCT product_id) n FROM social_posts WHERE created_by='A30' AND created_at > now() - interval '20 hours'`)).rows[0].n);
  // Owner decision 14 Dec 2026: auto-publish social posts (setting social_auto_publish, Admin → Marketing). Ads and email still need approval.
  const auto = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='social_auto_publish'`)).rows[0]?.value === true;
  // Safety for automatic posts: only products that passed the keyword screen (or the owner's review), re-screened now, with disclosure.
  const productsOn = productPosts(ctx);
  const xmas = productsOn && christmasPromo(ctx);
  const gifts = already || !xmas ? [] : await christmasPicks(ctx, perDay * 3);
  // Once shoppers can pay for real, one own product under $25 leads each day, also during the Christmas push
  // (Christmas-deadline slots stay with fast-shipping partner items). Traffic thread 16 Dec.
  const ownLead = already || !gifts.length ? [] : (await promotable(ctx, 4, 'US'))
    .filter((p) => (p.model === 'dropship' || p.model === 'print_on_demand') && p.cur === 'USD' && p.price <= 25 && p.image && p.legal_ok && !screenProduct(p.title).flagged
      && selectPaymentProvider('US', ctx.flags, ctx.env).mode === 'live').slice(0, 1);
  // Ad support (traffic thread 17 Dec): while system_settings.a30_focus is active, one of the carousel-ad products
  // (rotating daily) leads the own-product slot, even if posted recently, with its own utm_campaign.
  const focusCfg = (await ctx.db.query(`SELECT value FROM system_settings WHERE key='a30_focus'`)).rows[0]?.value as { slugSuffixes?: string[]; campaign?: string; until?: string; delivery?: string } | undefined;
  const focusOn = productsOn && seasonalPosts(ctx) && !already && !!focusCfg?.slugSuffixes?.length && !!focusCfg.until && ctx.now < new Date(focusCfg.until) && selectPaymentProvider('US', ctx.flags, ctx.env).mode === 'live';
  const focusPick = focusOn ? await (async () => {
    const sfx = focusCfg!.slugSuffixes!;
    const want = sfx[Math.floor(ctx.now.getTime() / 86400_000) % sfx.length]!;
    const row = (await ctx.db.query(`SELECT p.id, p.slug, p.title, p.deal_pct::float deal,
        (SELECT url FROM product_images i WHERE i.product_id=p.id ORDER BY sort_order LIMIT 1) image,
        o.price::float price, o.currency_code cur, o.model, o.country_code, o.delivery_info, o.source_merchant merchant,
        (coalesce(p.compliance->>'legal','true') = 'true' AND coalesce(p.compliance->>'safety','true') = 'true') legal_ok
      FROM products p JOIN offers o ON o.product_id=p.id AND o.status='active' AND o.availability='in_stock' AND o.country_code='US' AND o.model IN ('dropship','print_on_demand')
      WHERE p.status='active' AND p.slug LIKE '%-' || $1 ORDER BY o.price LIMIT 1`, [want])).rows[0];
    return row && row.legal_ok && !screenProduct(row.title).flagged ? row : null;
  })() : null;
  const focus = focusPick ? { campaign: focusCfg!.campaign ?? 'a30-newyear', delivery: focusCfg!.delivery ?? 'usually 1-2 weeks' } : undefined;
  const lead = focusPick ? [focusPick] : ownLead;
  const products = already || !productsOn ? [] : focusPick ? [focusPick, ...(gifts.length ? gifts : ownLead).filter((g) => g.id !== focusPick.id)].slice(0, perDay)
    : gifts.length ? [...lead, ...gifts].slice(0, perDay)
    // Market first (owner: first sale in the US): products with an offer in DEFAULT_MARKET; other markets only if none are left.
    : await (async () => {
      const ok = (rows: Awaited<ReturnType<typeof promotable>>) => rows.filter((p) => p.legal_ok && !screenProduct(p.title).flagged);
      // Owner 22 Dec 13:46 UTC: no 2-3 country focus. Each day's posts come from one market, rotating through every country
      // that has purchase-ready offers (never an excluded one), so prices are never mixed; the default market fills any gap.
      const market = await marketOfTheDay(ctx);
      const local = ok(await promotable(ctx, perDay * 4, market));
      const fill = local.length >= perDay ? [] : ok(await promotable(ctx, perDay * 4, (ctx.env.DEFAULT_MARKET ?? 'US').toUpperCase())).filter((p) => !local.some((l) => l.id === p.id));
      const all = [...local, ...fill];
      return [...all.filter((p) => p.image), ...all.filter((p) => !p.image)].slice(0, perDay);
    })();
  let drafted = 0, autoApproved = 0, collectionPosts = 0;
  // One collection post a day while the Christmas push runs: links to the /christmas page, image from its top pick.
  if (gifts.length) {
    const col = XMAS_COLLECTIONS[Math.floor(ctx.now.getTime() / 86400_000) % XMAS_COLLECTIONS.length]!;
    const pick = gifts.find((g) => g.price <= col.max && g.image) ?? (await christmasPicks(ctx, 1, col.max, false))[0];
    const done = Number((await ctx.db.query(`SELECT count(*) n FROM social_posts WHERE created_by='A30' AND content->>'collection' IS NOT NULL AND created_at > now() - interval '20 hours'`)).rows[0].n);
    if (pick?.image && !done) for (const platform of await draftPlatforms(ctx)) {
      const link = utm(`${site(ctx)}/christmas/${col.slug}`, platform, 'social', 'a30-christmas');
      const text = `${col.title}: picks from US stores we compare every day, prices checked.\nPartner stores show their delivery date before you pay; items sold by BuySense arrive after Christmas, in time for New Year.\n${DISCLOSURE}`;
      await ctx.db.query(`INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at) VALUES ($1,NULL,$2,true,'A30',$3,$4)`,
        [platform, JSON.stringify({ text, link, title: col.title, imageUrl: pick.image, collection: col.slug }), auto ? 'approved' : 'draft', auto ? ctx.now : null]);
      drafted++; collectionPosts++; if (auto) autoApproved++;
    }
  }
  for (const p of products) {
    for (const platform of await draftPlatforms(ctx)) {
      if (platform !== 'facebook' && !p.image) continue;
      const c = copy(ctx, p, platform, focusPick && p.id === focusPick.id ? focus : undefined);
      await ctx.db.query(`INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at) VALUES ($1,$2,$3,$4,'A30',$5,$6)`,
        [platform, p.id, JSON.stringify({ text: c.text, link: c.link, title: p.title, imageUrl: p.image ?? null }), affiliate(p.model), auto ? 'approved' : 'draft', auto ? ctx.now : null]);
      drafted++; if (auto) autoApproved++;
    }
  }
  let pagePosts = 0;
  if (!already) for (let i = 0; i < (productsOn ? 1 : Math.max(1, perDay)); i++) { const n = await pagePost(ctx, auto, productsOn ? 1 : Math.max(1, perDay)); if (!n) break; pagePosts += n; }
  drafted += pagePosts; if (auto) autoApproved += pagePosts;
  const videos = await ingestVideos(ctx, auto);
  drafted += videos; if (auto) autoApproved += videos;
  if (autoApproved) { await ctx.enqueueTask('A33', 'run_now', {}, `a33-auto-${day(ctx.now)}`); await ctx.enqueueTask('A34', 'run_now', {}, `a34-auto-${day(ctx.now)}`); }
  const waiting = Number((await ctx.db.query(`SELECT count(*) n FROM social_posts WHERE status='draft'`)).rows[0].n);
  if (drafted && !auto) await ctx.ownerAction({ kind: 'authorisation', service: 'marketing', urgency: 'normal', title: `${waiting} social posts are waiting for your approval`,
    reason: `New drafts for ${products.map((p) => p.title).join(', ')}. Nothing is posted until you approve it.`,
    recommendedResponse: 'Admin → Marketing: approve, edit or reject each post. Without platform tokens you can copy the text and post it yourself, then press "I posted it".',
    dedupeKey: `a30-drafts:${day(ctx.now)}` });
  return { drafted, autoApproved, productPosts: productsOn, adFocus: focusPick?.slug ?? null, videoPosts: videos, collectionPosts, pagePosts, christmas: !!gifts.length, autoPublish: auto, products: products.length, waiting, expired: expired.rowCount ?? 0, platformsConnected: socialConfig(ctx.env) };
};

/**
 * Daily product videos (owner decision 15 Dec 2026: one vidIQ video a day). The video is made outside the site and listed in a
 * JSON feed (VIDEO_FEED_URL, default content/videos.json in the repo): [{ id, product_slug, video_url }]. Each entry becomes a
 * Facebook video and an Instagram Reel for that product, under the same rules as other posts. The feed is untrusted: only
 * https video URLs, only live products that pass the screen, our own caption (never text from the feed).
 */
async function ingestVideos(ctx: AgentContext, auto: boolean): Promise<number> {
  const url = ctx.env.VIDEO_FEED_URL ?? 'https://raw.githubusercontent.com/offeranurag-01/global-commerce-platform/main/content/videos.json';
  if (url === 'off') return 0;
  let list: { id?: unknown; product_slug?: unknown; video_url?: unknown }[] = [];
  try {
    const res = await fetch(url, { signal: AbortSignal.timeout(15_000), headers: ctx.env.VIDEO_FEED_TOKEN ? { Authorization: `Bearer ${ctx.env.VIDEO_FEED_TOKEN}` } : {} });
    if (!res.ok) return 0;
    const j = await res.json();
    list = Array.isArray(j) ? j.slice(-30) : [];
  } catch { return 0; }
  let made = 0;
  for (const v of list) {
    const id = String(v.id ?? ''), slug = String(v.product_slug ?? ''), video = String(v.video_url ?? '');
    if (!/^[\w-]{4,80}$/.test(id) || !/^https:\/\/[^\s]+\.mp4(\?[^\s]*)?$/.test(video) || !slug) continue;
    if ((await ctx.db.query(`SELECT 1 FROM social_posts WHERE content->>'videoId'=$1 LIMIT 1`, [id])).rowCount) continue;
    const p = (await ctx.db.query(`SELECT p.id, p.slug, p.title, p.deal_pct::float deal, o.price::float price, o.currency_code cur, o.model, coalesce(m.name, o.source_merchant) merchant,
          (coalesce(p.compliance->>'legal','true') = 'true' AND coalesce(p.compliance->>'safety','true') = 'true') legal_ok
        FROM products p JOIN LATERAL (SELECT * FROM offers o WHERE o.product_id=p.id AND o.status='active' AND o.price > 0 ORDER BY o.price LIMIT 1) o ON true
        LEFT JOIN merchants m ON m.id=o.merchant_id WHERE p.slug=$1 AND p.status='active' AND NOT p.is_synthetic`, [slug])).rows[0];
    if (!p || !p.legal_ok || screenProduct(p.title).flagged) continue;
    for (const platform of ['facebook', 'instagram'] as const) {
      const c = copy(ctx, p, platform);
      await ctx.db.query(`INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at) VALUES ($1,$2,$3,$4,'A30',$5,$6)`,
        [platform, p.id, JSON.stringify({ text: `${c.text}\nVideo made with AI.`, link: c.link, title: p.title, videoUrl: video, videoId: id }), affiliate(p.model), auto ? 'approved' : 'draft', auto ? ctx.now : null]);
      made++;
    }
  }
  return made;
}

/** The series marker, not only the campaign: 8 of the 16 December reels carry another campaign name (plant-gifts, creators-open-call, ...). */
export const IS_REEL_SQL = `(coalesce(created_by = 'service-reels', false) OR coalesce(content->>'campaign' LIKE 'reel-%', false))`;

/**
 * Coordinator, 25 Dec 2026: when the daily cap is full, the waiting posts go out in this order, not just oldest first:
 * the daily service reels, then the creator call (applications close 28 Dec), then the 1 January launch posts and the plant gift
 * posts (owner 24 Dec: promote plants as gifts; one expired on 26 Dec behind routine posts), then the rest.
 * Nothing is skipped or deleted and the cap is unchanged; a post still never goes out before its scheduled time.
 */
export const POST_PRIORITY_SQL = `CASE WHEN ${IS_REEL_SQL} THEN 0
  WHEN content->>'campaign' = 'creators-open-call' THEN 1
  WHEN content->>'campaign' LIKE 'launch%' OR content->>'link' LIKE '%utm_campaign=launch-%' THEN 2
  WHEN created_by = 'plant-gifts' THEN 2 ELSE 3 END`;

/**
 * Owner, 24 Dec 2026: two service reels every day at 5 PM and 9 PM IST. Reels and other posts have separate limits, so other
 * posts can no longer use up the reels' places. Reels get 3, not 2: today's reel may run a little earlier than yesterday's did.
 */
export const REEL_CAP = 3;
export const REEL_SLOTS = 2;

/** The approved posts that may go out now on one platform, in priority order. */
export async function duePosts(db: Pick<AgentContext['db'], 'query'>, platform: string, cap: number): Promise<{ id: string; content: unknown }[]> {
  const split = platform === 'facebook' || platform === 'instagram';
  const n = (await db.query(`SELECT count(*) FILTER (WHERE ${IS_REEL_SQL})::int reels, count(*) FILTER (WHERE NOT ${IS_REEL_SQL})::int others
    FROM social_posts WHERE platform=$1 AND status='published' AND published_at > now() - interval '24 hours'`, [platform])).rows[0];
  const others = Math.max(0, split ? cap - REEL_SLOTS - n.others : cap - n.reels - n.others);
  const reels = split && cap > 0 ? Math.max(0, REEL_CAP - n.reels) : others;
  const due = `SELECT id, content, approved_at FROM social_posts WHERE platform=$1 AND status='approved' AND (scheduled_for IS NULL OR scheduled_for <= now())`;
  if (!split) return (await db.query(`${due} ORDER BY ${POST_PRIORITY_SQL}, approved_at LIMIT $2`, [platform, others])).rows;
  return [
    ...(await db.query(`${due} AND ${IS_REEL_SQL} ORDER BY approved_at LIMIT $2`, [platform, reels])).rows,
    ...(await db.query(`${due} AND NOT ${IS_REEL_SQL} ORDER BY ${POST_PRIORITY_SQL}, approved_at LIMIT $2`, [platform, others])).rows,
  ];
}

async function publishApproved(ctx: AgentContext, platforms: string[]) {
  const cfg = socialConfig(ctx.env) as Record<string, boolean>;
  // S17.4 daily caps (max): Facebook 2, Instagram 2, Pinterest 5; SOCIAL_DAILY_POST_CAP overrides all.
  // Owner 24 Dec 2026: two reels a day beside the photo posts, so Facebook and Instagram go from 3 to 6 a day. Pinterest 10.
  const CAPS: Record<string, number> = { facebook: 6, instagram: 6, pinterest: 10 };
  const out: Record<string, number> = { published: 0, failed: 0, skipped: 0 };
  for (const platform of platforms) {
    if (!cfg[platform]) continue;
    // Posts the daily cap could not fit within 36 hours make way for fresher ones (Pinterest's cap of 10 takes every daily post).
    await ctx.db.query(`UPDATE social_posts SET status='cancelled', error='expired: the daily cap was full for 36 hours' WHERE platform=$1 AND status='approved' AND approved_at < now() - interval '36 hours'`, [platform]);
    // Facebook posts that failed only because a system-user token was used instead of a Page token (fixed 15 Dec): retry once.
    // Posts that failed while Meta blocked API access (16-17 Dec) get one more try.
    if (platform !== 'pinterest') await ctx.db.query(`UPDATE social_posts SET status='approved', error=NULL, content = content || '{"retriedBlocked":true}'::jsonb
        WHERE platform=$1 AND status='failed' AND created_at > now() - interval '2 days' AND error ~* 'API access blocked|5258005' AND NOT (content ? 'retriedBlocked')`, [platform]);
    if (platform === 'facebook') await ctx.db.query(`UPDATE social_posts SET status='approved', error=NULL, content = content || '{"retriedPageToken":true}'::jsonb
        WHERE platform='facebook' AND status='failed' AND created_at > now() - interval '3 days' AND error LIKE 'Meta 403: (#200)%' AND NOT (content ? 'retriedPageToken')`);
    const rows = await duePosts(ctx.db, platform, Number(ctx.env.SOCIAL_DAILY_POST_CAP ?? CAPS[platform] ?? 2));
    for (const r of rows) {
      const c = r.content as { text: string; link: string; title: string; imageUrl?: string; videoUrl?: string; igContainer?: string };
      try {
        let id: string | null;
        if (c.videoUrl && platform === 'facebook') id = await publishFacebookVideo(ctx.env, { description: facebookVideoText(c.text, c.link), videoUrl: c.videoUrl });
        else if (c.videoUrl && platform === 'instagram') {
          // Reels are processed by Meta first: start once, then publish on a later run when ready.
          const container = c.igContainer ?? await startInstagramReel(ctx.env, { caption: instagramCaption(c.text, c.link, site(ctx)), videoUrl: c.videoUrl });
          if (!c.igContainer) await ctx.db.query(`UPDATE social_posts SET content = content || $2::jsonb WHERE id=$1`, [r.id, JSON.stringify({ igContainer: container })]);
          id = await finishInstagramReel(ctx.env, container);
          if (!id) { out.skipped!++; await ctx.enqueueTask('A33', 'run_now', {}, `a33-reel-${container}-${Math.floor(ctx.now.getTime() / 600_000)}`); continue; }
        } else id = platform === 'facebook' ? await publishFacebook(ctx.env, { message: c.text, link: c.link })
          : platform === 'instagram' ? await publishInstagram(ctx.env, { caption: instagramCaption(c.text, c.link, site(ctx)), imageUrl: c.imageUrl! })
          : await publishPinterest(ctx.env, { title: c.title, description: c.text, link: c.link, imageUrl: c.imageUrl! });
        await ctx.db.query(`UPDATE social_posts SET status='published', published_at=now(), platform_post_id=$2, error=NULL WHERE id=$1`, [r.id, id]);
        if (platform === 'pinterest') await ctx.db.query(`DELETE FROM system_settings WHERE key='pinterest_blocked'`);
        else await metaOk(ctx);
        out.published!++;
      } catch (e) {
        const msg = String((e as Error).message);
        // Pinterest access not granted yet (Trial app / token without pins:write): keep the pin queued, note it once a day
        // and stop for this run. A34 keeps checking every hour (owner 16 Dec: no agent sleeps without the owner's OK).
        if (platform !== 'pinterest' && META_BLOCKED.test(msg)) { await metaBlocked(ctx, msg); out.blocked = (out.blocked ?? 0) + 1; break; }
        if (platform === 'pinterest' && /Pinterest (401|403)/.test(msg)) {
          await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ('pinterest_blocked', $1::jsonb)
            ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value`, [JSON.stringify({ at: ctx.now.toISOString(), error: msg.slice(0, 300) })]);
          await ctx.ownerAction({ kind: 'credentials', service: 'pinterest', urgency: 'normal', title: 'Pinterest pins wait for write access',
            reason: msg.slice(0, 600), recommendedResponse: 'developers.pinterest.com → your app → request Standard access, then generate a token with boards:read, boards:write, pins:read and pins:write and replace PINTEREST_ACCESS_TOKEN in Hostinger. A34 checks every hour and starts posting by itself.',
            dedupeKey: `a34-access:${day(ctx.now)}` });
          out.blocked = (out.blocked ?? 0) + 1;
          break;
        }
        await ctx.db.query(`UPDATE social_posts SET status='failed', error=$2 WHERE id=$1`, [r.id, msg.slice(0, 400)]);
        out.failed!++;
        if (platform === 'facebook' && /Page token|pages_manage_posts/.test(msg))
          await ctx.ownerAction({ kind: 'credentials', service: 'meta', urgency: 'urgent', title: 'Facebook posts need a token with Page posting permission',
            reason: msg.slice(0, 600), recommendedResponse: 'Meta Business settings → System users → BuySenseAPI → Generate token with pages_manage_posts and pages_read_engagement (Page task "Content"), then replace META_PAGE_ACCESS_TOKEN in Hostinger.',
            dedupeKey: `a33-fb-page-token:${day(ctx.now)}` });
      }
    }
  }
  return out;
}
/** A33 Instagram and Facebook: publishes owner-approved posts within the daily cap. */
export const metaPublisher: AgentHandler = async (ctx) => publishApproved(ctx, ['facebook', 'instagram']);
/** A34 Pinterest: publishes owner-approved Pins within the daily cap. */
export const pinterestPublisher: AgentHandler = async (ctx) => publishApproved(ctx, ['pinterest']);

/** A36 Email Marketing: weekly deals email drafted for approval; approved campaigns go to confirmed subscribers in batches. */
export const emailMarketing: AgentHandler = async (ctx) => {
  // Owner 19 Dec 2026: one-to-one emails the owner asked for go out from info@ within the hour (queued by a workflow).
  const ownerMail = await sendOwnerOutbox(ctx.db as never, ctx.env).catch(async (e) => { await ctx.log('warn', 'owner outbox failed', { error: (e as Error).message }); return null; });
  if (ownerMail && (ownerMail.sent || ownerMail.failed)) await ctx.log(ownerMail.failed ? 'warn' : 'info', 'owner emails', ownerMail);
  // Owner 29 Dec 2026: the daily purchasing opportunity newsletter has its own list; only today's saved issue goes out.
  const opportunities = await sendOpportunityIssue(ctx.db as never, ctx.env, ctx.now).catch(async (e) => { await ctx.log('warn', 'opportunity newsletter failed', { error: (e as Error).message }); return null; });
  const subscribers = Number((await ctx.db.query(`SELECT count(*) n FROM marketing_consent WHERE channel='email' AND status='opted_in'`)).rows[0].n);
  let drafted = false;
  const recent = Number((await ctx.db.query(`SELECT count(*) n FROM campaigns WHERE kind='email' AND created_at > now() - interval '6 days' AND status <> 'rejected'`)).rows[0].n);
  if (!recent && subscribers > 0) {
    const items = await promotable(ctx, 6);
    if (items.length) {
      const lines = items.map((p) => `• ${p.title}: ${money(p.price, p.cur)} at ${p.merchant ?? 'the seller'}${p.deal >= 5 ? ` (${Math.round(p.deal)}% below its 30-day high)` : ''}\n  ${utm(`${site(ctx)}/p/${p.slug}`, 'newsletter', 'email', 'weekly')}`);
      const anyAff = items.some((p) => affiliate(p.model));
      const text = `This week's picks from BuySense, chosen on price, availability and listing quality.\n\n${lines.join('\n\n')}\n\nPrices change often; the product page shows the latest price and its history.\n\nBuying for a business? Compare supplier quotes free: ${site(ctx)}/rfq/analyse?utm_source=email&utm_medium=email&utm_campaign=a36-rfq${anyAff ? `\n\n${DISCLOSURE}` : ''}`;
      await ctx.db.query(`INSERT INTO campaigns (name, channel, kind, status, payload, created_by) VALUES ($1,'email','email','draft',$2,'A36')`,
        [`Weekly picks ${day(ctx.now)}`, JSON.stringify({ subject: `This week's picks: ${items[0]!.title.slice(0, 60)} and more`, text })]);
      drafted = true;
      await ctx.ownerAction({ kind: 'authorisation', service: 'marketing', title: `Weekly email to ${subscribers} subscribers is ready for approval`, reason: 'Nothing is sent until you approve it.',
        recommendedResponse: 'Admin → Marketing → Email: read it, then approve or reject.', dedupeKey: `a36-draft:${day(ctx.now)}` });
    }
  }
  // Send approved campaigns in batches (one-click unsubscribe in every email).
  let sent = 0, failed = 0;
  const camp = (await ctx.db.query(`SELECT id, payload FROM campaigns WHERE kind='email' AND status IN ('approved','sending') ORDER BY approved_at LIMIT 1`)).rows[0];
  if (camp) {
    await ctx.db.query(`UPDATE campaigns SET status='sending', updated_at=now() WHERE id=$1`, [camp.id]);
    const batch = Number(ctx.env.MARKETING_EMAIL_BATCH ?? 40);
    const to = (await ctx.db.query(`SELECT mc.email, mc.stop_token FROM marketing_consent mc WHERE mc.channel='email' AND mc.status='opted_in'
        AND NOT EXISTS (SELECT 1 FROM campaign_recipients r WHERE r.campaign_id=$1 AND r.email=mc.email) ORDER BY mc.changed_at LIMIT $2`, [camp.id, batch])).rows;
    for (const r of to) {
      let token = r.stop_token as string | null;
      if (!token) { token = randomUUID().replace(/-/g, ''); await ctx.db.query(`UPDATE marketing_consent SET stop_token=$2 WHERE email=$1 AND channel='email'`, [r.email, token]); }
      const stop = `${site(ctx)}/api/newsletter/stop?token=${token}`;
      const res = await sendMail(ctx.db, ctx.env, { kind: 'marketing', to: r.email, subject: camp.payload.subject, relatedId: camp.id, listUnsubscribe: stop,
        text: `${camp.payload.text}\n\n—\nYou get this because you subscribed at ${site(ctx)}. Unsubscribe with one click: ${stop}` });
      if (res.status === 'skipped') break; // SMTP missing or daily limit: try again next run
      await ctx.db.query(`INSERT INTO campaign_recipients (campaign_id, email, status) VALUES ($1,$2,$3) ON CONFLICT DO NOTHING`, [camp.id, r.email, res.status]);
      if (res.status === 'sent') sent++; else failed++;
    }
    const left = Number((await ctx.db.query(`SELECT count(*) n FROM marketing_consent mc WHERE mc.channel='email' AND mc.status='opted_in'
        AND NOT EXISTS (SELECT 1 FROM campaign_recipients r WHERE r.campaign_id=$1 AND r.email=mc.email)`, [camp.id])).rows[0].n);
    await ctx.db.query(`UPDATE campaigns SET sent_count=sent_count+$2, status=CASE WHEN $3::int = 0 THEN 'sent' ELSE 'sending' END, updated_at=now() WHERE id=$1`, [camp.id, sent, left]);
  }
  return { subscribers, drafted, sent, failed, opportunities };
};

/** A39 Advertising: Meta traffic ads inside the owner's daily cap. Drafts need approval; the cap is enforced every hour. */
export const advertising: AgentHandler = async (ctx) => {
  try {
    const r = await advertisingRun(ctx);
    if ('account' in r) await metaOk(ctx);
    return r;
  } catch (e) {
    const msg = String((e as Error).message);
    if (!META_BLOCKED.test(msg)) throw e;
    await metaBlocked(ctx, msg);
    return { blocked: true, error: msg.slice(0, 300) };
  }
};
const advertisingRun = async (ctx: AgentContext): Promise<Record<string, unknown>> => {
  const capRow = (await ctx.db.query(`SELECT amount::float a, currency_code c FROM budgets WHERE key='paid_ads_daily_inr'`)).rows[0];
  const cap = Number(capRow?.a ?? 0);
  const all = (await ctx.db.query(`SELECT id, status, platform_ids, payload, daily_budget::float budget FROM campaigns WHERE kind='meta_ads' AND status IN ('active','paused','approved','draft')`)).rows;
  // Campaigns run by hand from the traffic thread's Meta connection (17 Dec carousel ad): A39 never pauses, resumes or adds to them.
  const external = new Set<string>(((await ctx.db.query(`SELECT value FROM system_settings WHERE key='ads_watch'`)).rows[0]?.value?.externalCampaigns ?? []) as string[]);
  const ours = all.filter((x) => !external.has(String(x.platform_ids?.campaign ?? '')));
  const pauseAll = async (reason: string) => {
    let n = 0;
    for (const c of ours.filter((x) => x.status === 'active')) {
      await setAdStatus(ctx.env, c.platform_ids.campaign, 'PAUSED');
      await ctx.db.query(`UPDATE campaigns SET status='paused', payload = payload || $2::jsonb, error=$3, updated_at=now() WHERE id=$1`, [c.id, JSON.stringify({ pausedByCap: day(ctx.now) }), reason]);
      n++;
    }
    return n;
  };
  if (!adsConfigured(ctx.env)) return { cap, note: 'Meta ads keys not set (META_ADS_ACCESS_TOKEN, META_AD_ACCOUNT_ID, META_PAGE_ID)' };
  const acct = await adAccountInfo(ctx.env);
  if (acct.currency !== 'INR') {
    await ctx.ownerAction({ kind: 'financial_limit', service: 'meta_ads', urgency: 'urgent', title: 'Meta ad account is not in INR', reason: `The account currency is ${acct.currency || 'unknown'}; the Rs ${cap}/day cap can only be enforced on an INR account, so no ads will run.`,
      recommendedResponse: 'Use an ad account whose currency is INR (set when the account is created) and put its ID in META_AD_ACCOUNT_ID.', dedupeKey: `a39-currency:${acct.currency}` });
    return { cap, paused: await pauseAll('ad account currency is not INR'), note: 'account currency not INR' };
  }
  const ins = await adInsightsToday(ctx.env);
  const spend = ins.spend;
  // Daily report (traffic thread, 15 Dec): clicks and cost per click next to spend, shown in Admin → Marketing.
  await ctx.db.query(`INSERT INTO ad_spend_daily (day, platform, spend, currency_code, clicks, link_clicks, impressions, cpc) VALUES ($1,'meta',$2,'INR',$3,$4,$5,$6)
      ON CONFLICT (day, platform) DO UPDATE SET spend=EXCLUDED.spend, clicks=EXCLUDED.clicks, link_clicks=EXCLUDED.link_clicks, impressions=EXCLUDED.impressions, cpc=EXCLUDED.cpc, checked_at=now()`,
    [day(ctx.now), spend, ins.clicks, ins.linkClicks, ins.impressions, ins.cpc]);
  const report = { clicks: ins.clicks, linkClicks: ins.linkClicks, impressions: ins.impressions, cpc: ins.cpc };
  if (cap <= 0) return { cap, spend, ...report, paused: await pauseAll('paid ads budget is 0') };
  // Pause at 95% so spend between hourly checks stays under the cap.
  if (spend >= cap * 0.95) return { cap, spend, ...report, paused: await pauseAll(`daily cap reached (Rs ${spend.toFixed(2)} of Rs ${cap})`) };

  let resumed = 0, launched = 0, drafted = 0;
  for (const c of ours.filter((x) => x.status === 'paused' && x.payload.pausedByCap && x.payload.pausedByCap !== day(ctx.now))) {
    await setAdStatus(ctx.env, c.platform_ids.campaign, 'ACTIVE');
    await ctx.db.query(`UPDATE campaigns SET status='active', error=NULL, payload = payload - 'pausedByCap', updated_at=now() WHERE id=$1`, [c.id]);
    c.status = 'active'; resumed++;
  }
  // Drafts follow the owner's current cap (owner raised it to Rs 150 on 15 Dec), so an approval launches at today's cap.
  for (const c of ours.filter((x) => ['draft', 'approved'].includes(x.status) && Number(x.payload?.dailyBudgetInr) !== cap)) {
    c.payload = { ...c.payload, dailyBudgetInr: cap };
    await ctx.db.query(`UPDATE campaigns SET payload = payload || jsonb_build_object('dailyBudgetInr', $2::numeric), daily_budget=$2, updated_at=now() WHERE id=$1`, [c.id, cap]);
  }
  const committed = () => ours.filter((x) => x.status === 'active').reduce((s, x) => s + (x.budget ?? 0), 0);
  for (const c of ours.filter((x) => x.status === 'approved')) {
    // A second ad inside a running campaign adds no budget: the campaign's daily budget (within the cap) is the total.
    if (c.payload.sharesCampaign) {
      const host = ours.find((x) => x.id === c.payload.hostId && x.status === 'active');
      if (!host) { await ctx.db.query(`UPDATE campaigns SET error='waiting: its campaign is not running', updated_at=now() WHERE id=$1`, [c.id]); continue; }
      try {
        const ids = await createTrafficAd(ctx.env, { name: `BuySense ${c.payload.title}`.slice(0, 200), dailyBudgetMinor: 0, countries: c.payload.countries, link: c.payload.link,
          message: c.payload.message, headline: c.payload.headline, imageUrl: c.payload.cards?.length ? undefined : c.payload.imageUrl ?? undefined, cards: c.payload.cards,
          existing: { ...(c.platform_ids ?? {}), campaign: host.platform_ids.campaign, adset: host.platform_ids.adset } });
        await setAdStatus(ctx.env, ids.ad, 'ACTIVE');
        await ctx.db.query(`UPDATE campaigns SET status='active', platform_ids=$2, daily_budget=0, currency_code='INR', budget=0, starts_at=now(), error=NULL, updated_at=now() WHERE id=$1`, [c.id, JSON.stringify(ids)]);
        c.status = 'active'; c.budget = 0; launched++;
      } catch (e) {
        const partial = (e as { ids?: Record<string, string> }).ids;
        await ctx.db.query(`UPDATE campaigns SET error=$2, platform_ids=coalesce($3::jsonb, platform_ids), updated_at=now() WHERE id=$1`, [c.id, String((e as Error).message).slice(0, 400), partial ? JSON.stringify(partial) : null]);
      }
      continue;
    }
    const budget = Math.min(Number(c.payload.dailyBudgetInr ?? cap), allowedAdSpend(ctx.flags, cap, committed()));
    if (budget < 1) { await ctx.db.query(`UPDATE campaigns SET error=$2, updated_at=now() WHERE id=$1`, [c.id, `waiting: the Rs ${cap}/day cap is already used by running ads`]); continue; }
    try {
      const ids = await createTrafficAd(ctx.env, { name: `BuySense ${c.payload.title}`.slice(0, 200), dailyBudgetMinor: Math.round(budget * 100), countries: c.payload.countries,
        link: c.payload.link, message: c.payload.message, headline: c.payload.headline, imageUrl: c.payload.imageUrl ?? undefined, existing: c.platform_ids ?? undefined });
      for (const id of [ids.ad, ids.adset, ids.campaign]) await setAdStatus(ctx.env, id, 'ACTIVE');
      await ctx.db.query(`UPDATE campaigns SET status='active', platform_ids=$2, daily_budget=$3, currency_code='INR', budget=$3, starts_at=now(), error=NULL, updated_at=now() WHERE id=$1`, [c.id, JSON.stringify(ids), budget]);
      c.status = 'active'; c.budget = budget; launched++;
    } catch (e) {
      // Objects already created stay PAUSED in Meta and are reused next time (no duplicate campaigns); the owner's approval stands for 3 tries.
      const partial = (e as { ids?: Record<string, string> }).ids;
      // An app still in Development mode is an owner setting, not a bad ad: keep waiting without using up the tries.
      const tries = Number(c.payload.launchTries ?? 0) + (/development mode/i.test(String((e as Error).message)) ? 0 : 1);
      await ctx.db.query(`UPDATE campaigns SET status=$3, error=$2, platform_ids=coalesce($4::jsonb, platform_ids), payload = payload || jsonb_build_object('launchTries', $5::int), updated_at=now() WHERE id=$1`,
        [c.id, String((e as Error).message).slice(0, 400), tries >= 3 ? 'failed' : 'approved', partial ? JSON.stringify(partial) : null, tries]);
    }
  }
  // Christmas push: one US traffic ad to a /christmas collection replaces an older, unapproved product draft.
  // No US partner gift with an image yet: still send people to the collection page, with the brand image (traffic thread, 15 Dec).
  const xmasPick = christmasPromo(ctx) ? (await christmasPicks(ctx, 1, XMAS_COLLECTIONS[0]!.max, false))[0] : undefined;
  const xmasAd = christmasPromo(ctx) ? { image: xmasPick?.image ?? `${site(ctx)}/og-image-1200x630.png` } : undefined;
  if (xmasAd && !ours.some((x) => x.payload?.christmas && ['draft', 'approved', 'active'].includes(x.status))) {
    for (const old of ours.filter((x) => x.status === 'draft')) {
      await ctx.db.query(`UPDATE campaigns SET status='cancelled', error='replaced by the Christmas US ad', updated_at=now() WHERE id=$1`, [old.id]);
      old.status = 'cancelled';
    }
    if (!ours.some((x) => ['approved', 'active'].includes(x.status))) {
      const col = XMAS_COLLECTIONS[0]!;
      const link = utm(`${site(ctx)}/christmas/${col.slug}`, 'meta', 'paid', 'a39-christmas');
      const payload = { christmas: true, collection: col.slug, title: col.title, link, countries: ['US'], imageUrl: xmasAd.image, dailyBudgetInr: cap, headline: col.title.slice(0, 40),
        message: `${col.title} from US stores, prices checked daily on BuySense. Each store shows its delivery date before you pay. ${DISCLOSURE}` };
      await ctx.db.query(`INSERT INTO campaigns (name, channel, kind, status, payload, daily_budget, currency_code, created_by) VALUES ($1,'meta','meta_ads','draft',$2,$3,'INR','A39')`,
        [`Meta ad: ${col.title} (US)`, JSON.stringify(payload), cap]);
      drafted++;
      ours.push({ status: 'draft', payload } as never);
      await ctx.ownerAction({ kind: 'financial_limit', service: 'meta_ads', urgency: 'urgent', title: `Christmas ad ready for approval (US, up to Rs ${cap}/day)`,
        reason: `Traffic ad to ${site(ctx)}/christmas/${col.slug} shown in the US. Nothing is spent until you approve it. The ad account also needs a payment method in Meta Billing before Meta will deliver it.`,
        recommendedResponse: 'Add a payment method in Meta Ads Manager → Billing, then Admin → Marketing → Ads: approve. The agent pauses every ad at the daily cap.', dedupeKey: `a39-xmas:${col.slug}` });
    }
  }
  // Keep one proposal waiting when nothing is running: the best featured product in a market Meta can reach.
  if (!ours.some((x) => ['draft', 'approved', 'active'].includes(x.status))) {
    const market = (ctx.env.ADS_COUNTRY ?? 'IN').toUpperCase();
    const p = (await promotable(ctx, 1, market))[0];
    if (p) {
      const link = utm(`${site(ctx)}/p/${p.slug}`, 'meta', 'paid', 'a39');
      const deal = p.deal >= 5 ? ` ${Math.round(p.deal)}% below its 30-day high.` : '';
      const payload = { productId: p.id, title: p.title, link, countries: [market], imageUrl: p.image, dailyBudgetInr: cap, headline: p.title.slice(0, 40),
        message: `${p.title}: ${money(p.price, p.cur)} at ${p.merchant ?? 'the seller'}.${deal} Compare prices on BuySense.${affiliate(p.model) ? ` ${DISCLOSURE}` : ''}` };
      await ctx.db.query(`INSERT INTO campaigns (name, channel, kind, status, payload, daily_budget, currency_code, created_by) VALUES ($1,'meta','meta_ads','draft',$2,$3,'INR','A39')`,
        [`Meta ad: ${p.title}`.slice(0, 200), JSON.stringify(payload), cap]);
      drafted++;
      await ctx.ownerAction({ kind: 'financial_limit', service: 'meta_ads', title: `Ad ready for approval (up to Rs ${cap}/day)`, reason: `Traffic ad for "${p.title}" shown in ${market}. Nothing is spent until you approve it.`,
        recommendedResponse: 'Admin → Marketing → Ads: approve or reject. The agent pauses every ad when today\'s spend reaches the cap.', dedupeKey: `a39-draft:${p.id}` });
    }
  }
  // Own-product ad (traffic thread, 16 Dec): once shoppers can pay for real, propose our best own product as a second ad in the running
  // campaign. Same campaign budget, so the total stays within the cap. Waits for the owner's approval like every ad.
  const host = ours.find((x) => x.status === 'active' && x.platform_ids?.campaign && x.platform_ids?.adset && !x.payload?.sharesCampaign);
  const hostCountry = String(host?.payload?.countries?.[0] ?? 'US');
  // Christmas A/B creative (traffic thread, 16 Dec: CTR fell to 0.3%): a carousel of 3-4 real US partner gifts with their real prices,
  // as a second ad in the running Christmas campaign. Meta splits the same budget between the two ads; owner approval needed.
  if (host?.payload?.christmas && christmasPromo(ctx) && !ours.some((x) => x.payload?.abTest && ['draft', 'approved', 'active'].includes(x.status))) {
    const col = XMAS_COLLECTIONS[0]!;
    const picks = (await christmasPicks(ctx, 8, col.max, false)).filter((g) => g.image && g.legal_ok && !screenProduct(g.title).flagged).slice(0, 4);
    if (picks.length >= 3) {
      const link = utm(`${site(ctx)}/christmas/${col.slug}`, 'meta', 'paid', 'a39-christmas-b');
      const cards = picks.map((g) => ({ link: utm(`${site(ctx)}/p/${g.slug}`, 'meta', 'paid', 'a39-christmas-b'), name: g.title, description: g.cur === 'USD' ? `$${g.price.toFixed(2)}` : money(g.price, g.cur), imageUrl: g.image! }));
      const payload = { sharesCampaign: true, abTest: true, hostId: host.id, title: `${col.title} (carousel B)`, link, countries: host.payload.countries, cards, dailyBudgetInr: 0, headline: col.title.slice(0, 40),
        message: `${col.title}, real prices checked today. Each store shows its delivery date before you pay. ${DISCLOSURE}` };
      await ctx.db.query(`INSERT INTO campaigns (name, channel, kind, status, payload, daily_budget, currency_code, created_by) VALUES ($1,'meta','meta_ads','draft',$2,0,'INR','A39')`,
        [`Meta ad B (carousel, same campaign): ${col.title}`, JSON.stringify(payload)]);
      ours.push({ status: 'draft', payload } as never);
      drafted++;
      await ctx.ownerAction({ kind: 'financial_limit', service: 'meta_ads', urgency: 'urgent', title: 'Christmas ad B (carousel) ready for approval (no extra budget)',
        reason: `A/B test: ${picks.length} real US gifts with their prices (${picks.map((g) => `${g.title.slice(0, 30)} ${money(g.price, g.cur)}`).join('; ')}) as a second ad in the running Christmas campaign. Same Rs ${cap}/day in total; Meta shows the better ad more.`,
        recommendedResponse: 'Admin → Marketing → Ads: approve or reject.', dedupeKey: `a39-xmas-b:${day(ctx.now)}` });
    }
  }
  if (host && selectPaymentProvider(hostCountry, ctx.flags, ctx.env).mode === 'live' && !ours.some((x) => x.payload?.sharesCampaign && !x.payload?.abTest && ['draft', 'approved', 'active'].includes(x.status))) {
    const own = (await promotable(ctx, 20, hostCountry)).find((x) => x.image && (x.model === 'dropship' || x.model === 'print_on_demand') && x.legal_ok && !screenProduct(x.title).flagged);
    if (own) {
      const link = utm(`${site(ctx)}/p/${own.slug}`, 'meta', 'paid', 'a39-own');
      const payload = { sharesCampaign: true, hostId: host.id, productId: own.id, title: own.title, link, countries: host.payload.countries, imageUrl: own.image, dailyBudgetInr: 0,
        headline: own.title.slice(0, 40), message: `${own.title}: ${money(own.price, own.cur)}, sold and shipped by BuySense.${own.delivery_info ? ` ${String(own.delivery_info).slice(0, 120)}.` : ''}` };
      await ctx.db.query(`INSERT INTO campaigns (name, channel, kind, status, payload, daily_budget, currency_code, created_by) VALUES ($1,'meta','meta_ads','draft',$2,0,'INR','A39')`,
        [`Meta ad (2nd in running campaign): ${own.title}`.slice(0, 200), JSON.stringify(payload)]);
      drafted++;
      await ctx.ownerAction({ kind: 'financial_limit', service: 'meta_ads', urgency: 'urgent', title: 'Own-product ad ready for approval (no extra budget)',
        reason: `Second ad for "${own.title}" (${money(own.price, own.cur)}, sold by BuySense) inside the running campaign. It shares that campaign's Rs ${cap}/day, so total spend does not rise.`,
        recommendedResponse: 'Admin → Marketing → Ads: approve or reject.', dedupeKey: `a39-own:${own.id}` });
    }
  }
  return { cap, spend, ...report, resumed, launched, drafted, running: ours.filter((x) => x.status === 'active').length, account: acct.name };
};
