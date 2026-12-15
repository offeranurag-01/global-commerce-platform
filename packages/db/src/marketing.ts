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
const scrub = (s: string, env: Env) => [env.META_PAGE_ACCESS_TOKEN, env.META_ADS_ACCESS_TOKEN, env.PINTEREST_ACCESS_TOKEN]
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
  if (!res.ok || data.error) throw new PlatformError(scrub(`Meta ${res.status}: ${data.error?.message ?? JSON.stringify(data).slice(0, 200)}`, env));
  return data;
}

export const socialConfig = (env: Env) => ({
  facebook: !!(env.META_PAGE_ID && env.META_PAGE_ACCESS_TOKEN),
  instagram: !!(env.META_PAGE_ACCESS_TOKEN && env.META_IG_USER_ID),
  pinterest: !!(env.PINTEREST_ACCESS_TOKEN && env.PINTEREST_BOARD_ID),
});
export const adsConfigured = (env: Env) => !!(env.META_ADS_ACCESS_TOKEN && env.META_AD_ACCOUNT_ID && env.META_PAGE_ID);
const adAccount = (env: Env) => `act_${String(env.META_AD_ACCOUNT_ID).replace(/^act_/, '')}`;

export async function publishFacebook(env: Env, p: { message: string; link: string }) {
  const r = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_PAGE_ID}/feed`, { message: p.message, link: p.link });
  return String(r.id);
}
export async function publishInstagram(env: Env, p: { caption: string; imageUrl: string }) {
  const c = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_IG_USER_ID}/media`, { image_url: p.imageUrl, caption: p.caption });
  const r = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_IG_USER_ID}/media_publish`, { creation_id: c.id });
  return String(r.id);
}
/** Facebook Page video from a public video URL (Meta downloads it). */
export async function publishFacebookVideo(env: Env, p: { description: string; videoUrl: string }) {
  const r = await graph(env, env.META_PAGE_ACCESS_TOKEN!, 'POST', `${env.META_PAGE_ID}/videos`, { file_url: p.videoUrl, description: p.description });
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
export async function adSpendToday(env: Env) {
  const r = await graph(env, env.META_ADS_ACCESS_TOKEN!, 'GET', `${adAccount(env)}/insights`, { date_preset: 'today', fields: 'spend', level: 'account' });
  return Number(r.data?.[0]?.spend ?? 0);
}
export async function setAdStatus(env: Env, id: string, status: 'ACTIVE' | 'PAUSED') {
  await graph(env, env.META_ADS_ACCESS_TOKEN!, 'POST', id, { status });
}
/** Creates a traffic campaign (campaign budget = the daily cap), one ad set and one ad, all PAUSED; the caller activates it. */
export async function createTrafficAd(env: Env, p: { name: string; dailyBudgetMinor: number; countries: string[]; link: string; message: string; headline: string; imageUrl?: string }) {
  const t = env.META_ADS_ACCESS_TOKEN!; const acct = adAccount(env);
  const camp = await graph(env, t, 'POST', `${acct}/campaigns`, { name: p.name, objective: 'OUTCOME_TRAFFIC', status: 'PAUSED', special_ad_categories: [],
    daily_budget: String(Math.floor(p.dailyBudgetMinor)), bid_strategy: 'LOWEST_COST_WITHOUT_CAP' });
  const adset = await graph(env, t, 'POST', `${acct}/adsets`, { name: `${p.name} – people`, campaign_id: camp.id, status: 'PAUSED',
    optimization_goal: 'LINK_CLICKS', billing_event: 'IMPRESSIONS', destination_type: 'WEBSITE',
    targeting: { geo_locations: { countries: p.countries }, age_min: 18 } });
  const creative = await graph(env, t, 'POST', `${acct}/adcreatives`, { name: `${p.name} – creative`,
    object_story_spec: { page_id: env.META_PAGE_ID, link_data: { link: p.link, message: p.message, name: p.headline, ...(p.imageUrl ? { picture: p.imageUrl } : {}), call_to_action: { type: 'SHOP_NOW', value: { link: p.link } } } } });
  const ad = await graph(env, t, 'POST', `${acct}/ads`, { name: p.name, adset_id: adset.id, creative: { creative_id: creative.id }, status: 'PAUSED' });
  return { campaign: String(camp.id), adset: String(adset.id), creative: String(creative.id), ad: String(ad.id) };
}
