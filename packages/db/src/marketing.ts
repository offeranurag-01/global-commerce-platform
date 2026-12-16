/**
 * Marketing platform clients (owner decision 14 Dec 2026: marketing agents on, paid ads Rs 100/day).
 * - Agents draft; nothing is posted, sent or spent until the owner approves it in Admin -> Marketing.
 * - Tokens come only from env vars and are never logged (errors are scrubbed).
 * - The paid ads cap is enforced in code (A39), never by a language model.
 */
type Env = Record<string, string | undefined>;
type Fetch = typeof fetch;
let fetchImpl: Fetch = (...a) => fetch(...a);
/** Tests point the clients at a local stand-in. */
export function setMarketingFetchForTests(f: Fetch | null) { fetchImpl = f ?? ((...a) => fetch(...a)); }

const graphBase = (env: Env) => `${env.META_GRAPH_BASE ?? 'https://graph.facebook.com'}/${env.META_GRAPH_VERSION ?? 'v26.0'}`;
const scrub = (s: string, env: Env) => [pageTokenCache?.token, env.META_PAGE_ACCESS_TOKEN, env.META_ADS_ACCESS_TOKEN, env.PINTEREST_ACCESS_TOKEN]
  .filter((t): t is string => !!t && t.length > 8).reduce((acc, t) => acc.split(t).join('***'), s).slice(0, 400);

export class PlatformError extends Error {}

async function graph(env: Env, token: string, method: 'GET' | 'POST', path: string, params: Record<string, unknown> = {}) {
  const body = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) if (v !== undefined) body.set(k, typeof v === 'string' ? v : JSON.stringify(v));
  body.set('access_token', token);
  const url = `${graphBase(env)}/${path.replace(/^\//, '')}`;
  const res = method === 'GET' ? await fetchImpl(`${url}?${body}`, { signal: AbortSignal.timeout(20_000) })
    : await fetchImpl(url, { method: 'POST', body, headers: { 'content-type': 'application/x-www-form-urlencoded' }, signal: AbortSignal.timeout(20_000) });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok || data.error) {
    const e = data.error ?? {};
    // Meta's generic "Invalid parameter" says nothing; its user title/message and subcode say which field and why.
    const detail = [e.error_user_title, e.error_user_msg, e.error_subcode ? `subcode ${e.error_subcode}` : ''].filter(Boolean).join(' – ');
    throw new PlatformError(scrub(`Meta ${res.status}: ${e.message ?? JSON.stringify(data).slice(0, 200)}${detail ? ` (${detail})` : ''}`, env));
  }
  return data;
}

export const socialConfig = (env: Env) => ({
  facebook: !!(env.META_PAGE_ID && env.META_PAGE_ACCESS_TOKEN),
  instagram: !!(env.META_PAGE_ACCESS_TOKEN && env.META_IG_USER_ID),
  pinterest: !!(env.PINTEREST_ACCESS_TOKEN && env.PINTEREST_BOARD_ID),
});
export const adsConfigured = (env: Env) => !!(env.META_ADS_ACCESS_TOKEN && env.META_AD_ACCOUNT_ID && env.META_PAGE_ID);
const adAccount = (env: Env) => `act_${String(env.META_AD_ACCOUNT_ID).replace(/^act_/, '')}`;

/**
 * Page posts need a Page access token. META_PAGE_ACCESS_TOKEN may be a system-user token (it works for Instagram),
 * so exchange it once for the Page's own token (GET /{page}?fields=access_token) and cache it for an hour.
 * If Meta returns no Page token, the system user lacks pages_manage_posts / pages_read_engagement: say so plainly.
 */
let pageTokenCache: { key: string; token: string; at: number } | null = null;
export function resetPageTokenCacheForTests() { pageTokenCache = null; }
export async function pageToken(env: Env): Promise<string> {
  const base = env.META_PAGE_ACCESS_TOKEN!;
  const key = `${env.META_PAGE_ID}:${base.slice(-12)}`;
  if (pageTokenCache && pageTokenCache.key === key && Date.now() - pageTokenCache.at < 3_600_000) return pageTokenCache.token;
  let token: string | undefined;
  try { token = (await graph(env, base, 'GET', `${env.META_PAGE_ID}`, { fields: 'access_token' })).access_token; }
  catch (e) { throw new PlatformError(`could not get a Page token for page ${env.META_PAGE_ID}: ${(e as Error).message}. Regenerate the system-user token with pages_manage_posts and pages_read_engagement.`); }
  if (!token) throw new PlatformError('Meta returned no Page token: regenerate the system-user token with pages_manage_posts and pages_read_engagement, and give the system user the Page task "Content".');
  pageTokenCache = { key, token, at: Date.now() };
  return token;
}
export async function publishFacebook(env: Env, p: { message: string; link: string }) {
  const r = await graph(env, await pageToken(env), 'POST', `${env.META_PAGE_ID}/feed`, { message: p.message, link: p.link });
  return String(r.id);
}
export async function publishInstagram(env: Env, p: { caption: string; imageUrl: string }) {
  const c = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_IG_USER_ID}/media`, { image_url: p.imageUrl, caption: p.caption });
  // Publishing before Meta has fetched the image fails with "Media ID is not available" (16 Dec): wait for the container, up to ~30 s.
  for (let i = 0; i < 10; i++) {
    const st = String((await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'GET', String(c.id), { fields: 'status_code' })).status_code ?? 'FINISHED');
    if (st === 'FINISHED') break;
    if (st === 'ERROR' || st === 'EXPIRED') throw new PlatformError(`Meta: Instagram could not process the image (${st}): ${p.imageUrl}`.slice(0, 400));
    await new Promise((r) => setTimeout(r, 3000));
  }
  const r = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_IG_USER_ID}/media_publish`, { creation_id: c.id });
  return String(r.id);
}
/** Facebook Page video from a public video URL (Meta downloads it). */
export async function publishFacebookVideo(env: Env, p: { description: string; videoUrl: string }) {
  const r = await graph(env, await pageToken(env), 'POST', `${env.META_PAGE_ID}/videos`, { file_url: p.videoUrl, description: p.description });
  return String(r.id);
}
/** Instagram Reel: create the container, then publish once Meta has processed it. Returns null while still processing. */
export async function startInstagramReel(env: Env, p: { caption: string; videoUrl: string }) {
  const c = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_IG_USER_ID}/media`, { media_type: 'REELS', video_url: p.videoUrl, caption: p.caption, share_to_feed: 'true' });
  return String(c.id);
}
export async function finishInstagramReel(env: Env, containerId: string): Promise<string | null> {
  const st = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'GET', containerId, { fields: 'status_code' });
  if (st.status_code === 'ERROR' || st.status_code === 'EXPIRED') throw new PlatformError(`Instagram could not process the video (${st.status_code})`);
  if (st.status_code !== 'FINISHED') return null;
  const r = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_IG_USER_ID}/media_publish`, { creation_id: containerId });
  return String(r.id);
}
export async function publishPinterest(env: Env, p: { title: string; description: string; link: string; imageUrl: string }) {
  const res = await fetchImpl(`${env.PINTEREST_API_BASE ?? 'https://api.pinterest.com'}/v5/pins`, {
    method: 'POST', signal: AbortSignal.timeout(20_000),
    headers: { authorization: `Bearer ${env.PINTEREST_ACCESS_TOKEN}`, 'content-type': 'application/json' },
    body: JSON.stringify({ board_id: env.PINTEREST_BOARD_ID, title: p.title.slice(0, 100), description: p.description.slice(0, 500), link: p.link, media_source: { source_type: 'image_url', url: p.imageUrl } }),
  });
  const data = (await res.json().catch(() => ({}))) as Record<string, any>;
  if (!res.ok) throw new PlatformError(scrub(`Pinterest ${res.status}: ${data.message ?? JSON.stringify(data).slice(0, 200)}`, env));
  return String(data.id);
}

// ── Meta ads (A39). Amounts in the account currency's minor unit (paise for INR). ──
export async function adAccountInfo(env: Env) {
  const r = await graph(env, env.META_ADS_ACCESS_TOKEN!, 'GET', adAccount(env), { fields: 'name,currency,account_status,timezone_name' });
  return { name: String(r.name ?? ''), currency: String(r.currency ?? ''), active: Number(r.account_status) === 1, timezone: String(r.timezone_name ?? '') };
}
/** Spend today in the ad account's own timezone and currency (major units). */
/** Today's account totals from Meta insights (spend in the account currency). */
export async function adInsightsToday(env: Env) {
  const r = await graph(env, env.META_ADS_ACCESS_TOKEN!, 'GET', `${adAccount(env)}/insights`, { date_preset: 'today', fields: 'spend,clicks,impressions,cpc,inline_link_clicks', level: 'account' });
  const d = r.data?.[0] ?? {};
  const n = (v: unknown) => (v === undefined || v === null || v === '' ? null : Number(v));
  return { spend: Number(d.spend ?? 0), clicks: n(d.clicks) ?? 0, linkClicks: n(d.inline_link_clicks), impressions: n(d.impressions) ?? 0, cpc: n(d.cpc) };
}
export async function adSpendToday(env: Env) { return (await adInsightsToday(env)).spend; }
export async function setAdStatus(env: Env, id: string, status: 'ACTIVE' | 'PAUSED') {
  await graph(env, env.META_ADS_ACCESS_TOKEN!, 'POST', id, { status });
}
/** Creates a traffic campaign (campaign budget = the daily cap), one ad set and one ad, all PAUSED; the caller activates it. */
export type AdIds = { campaign?: string; adset?: string; creative?: string; imageHash?: string; ad?: string };
/** Thrown when a later step fails: carries the objects already created (all PAUSED), so the next attempt continues instead of duplicating them. */
export class PartialAdError extends PlatformError { constructor(message: string, public ids: AdIds, public step: string) { super(message); } }

/** Uploads the ad picture to the ad account (link ads use the image hash; overriding a link's picture by URL is often refused). */
async function uploadAdImage(env: Env, token: string, acct: string, imageUrl: string) {
  const img = await fetchImpl(imageUrl, { signal: AbortSignal.timeout(20_000) });
  if (!img.ok) throw new PlatformError(`ad image ${img.status}: ${imageUrl}`);
  const bytes = Buffer.from(await img.arrayBuffer()).toString('base64');
  const r = await graph(env, token, 'POST', `${acct}/adimages`, { bytes });
  const first = Object.values((r.images ?? {}) as Record<string, { hash?: string }>)[0];
  if (!first?.hash) throw new PlatformError('Meta adimages: no image hash returned');
  return first.hash;
}

export type CarouselCard = { link: string; name: string; description: string; imageUrl: string };
export async function createTrafficAd(env: Env, p: { name: string; dailyBudgetMinor: number; countries: string[]; link: string; message: string; headline: string; imageUrl?: string; existing?: AdIds; cards?: CarouselCard[] }) {
  const t = env.META_ADS_ACCESS_TOKEN!; const acct = adAccount(env);
  const ids: AdIds = { ...(p.existing ?? {}) };
  let step = 'campaign';
  try {
    if (!ids.campaign) ids.campaign = String((await graph(env, t, 'POST', `${acct}/campaigns`, { name: p.name, objective: 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: [],
      daily_budget: String(Math.floor(p.dailyBudgetMinor)), bid_strategy: 'LOWEST_COST_WITHOUT_CAP' })).id);
    step = 'adset';
    if (!ids.adset) ids.adset = String((await graph(env, t, 'POST', `${acct}/adsets`, { name: `${p.name} – people`, campaign_id: ids.campaign, status: 'PAUSED',
      optimization_goal: 'LINK_CLICKS', billing_event: 'IMPRESSIONS', destination_type: 'WEBSITE',
      targeting: { geo_locations: { countries: p.countries }, age_min: 18, targeting_automation: { advantage_audience: 0 } } })).id);
    step = 'image';
    if (p.imageUrl && !ids.imageHash) ids.imageHash = await uploadAdImage(env, t, acct, p.imageUrl);
    step = 'creative';
    // Carousel (A/B test creative, 16 Dec): one card per real product, each with its own photo, title, price and link.
    const children = !ids.creative && p.cards?.length ? await Promise.all(p.cards.slice(0, 10).map(async (c) => ({ link: c.link, name: c.name.slice(0, 45), description: c.description.slice(0, 20),
      image_hash: await uploadAdImage(env, t, acct, c.imageUrl), call_to_action: { type: 'SHOP_NOW', value: { link: c.link } } }))) : null;
    if (!ids.creative) ids.creative = String((await graph(env, t, 'POST', `${acct}/adcreatives`, { name: `${p.name} – creative`,
      object_story_spec: { page_id: env.META_PAGE_ID, link_data: children
        ? { link: p.link, message: p.message, child_attachments: children, multi_share_optimized: true, multi_share_end_card: true }
        : { link: p.link, message: p.message, name: p.headline, ...(ids.imageHash ? { image_hash: ids.imageHash } : {}), call_to_action: { type: 'SHOP_NOW', value: { link: p.link } } } } })).id);
    step = 'ad';
    if (!ids.ad) ids.ad = String((await graph(env, t, 'POST', `${acct}/ads`, { name: p.name, adset_id: ids.adset, creative: { creative_id: ids.creative }, status: 'PAUSED' })).id);
  } catch (e) {
    throw new PartialAdError(`${step} step: ${(e as Error).message}`.slice(0, 400), ids, step);
  }
  return ids as Required<Omit<AdIds, 'imageHash'>> & { imageHash?: string };
}
