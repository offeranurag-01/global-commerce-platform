/**
 * Google Search Console API (read search analytics, list/submit sitemaps) with a service account.
 * The owner adds the service account email as a user on the property; the JSON key lives only in the
 * GOOGLE_SEARCH_CONSOLE_CREDENTIALS env var (raw JSON or base64 of it). Never logged.
 */
import { createSign } from 'node:crypto';

export interface GscConfig { email: string; key: string; site: string; tokenUrl: string; api: string }
export const GSC_SCOPE = 'https://www.googleapis.com/auth/webmasters';

export function gscConfig(env: Record<string, string | undefined>): GscConfig | null {
  const raw = env.GOOGLE_SEARCH_CONSOLE_CREDENTIALS?.trim();
  if (!raw) return null;
  let j: { client_email?: string; private_key?: string; token_uri?: string } | null = null;
  for (const s of [raw, Buffer.from(raw, 'base64').toString('utf8')]) { try { j = JSON.parse(s); break; } catch { /* try next */ } }
  if (!j?.client_email || !j.private_key) return null;
  let site = env.GSC_SITE_URL?.trim() || 'sc-domain:buysense.online';
  if (!site.startsWith('sc-domain:') && !site.endsWith('/')) site += '/';
  return { email: j.client_email, key: j.private_key.replace(/\\n/g, '\n'), site, tokenUrl: j.token_uri ?? 'https://oauth2.googleapis.com/token', api: env.GSC_API_BASE ?? 'https://www.googleapis.com/webmasters/v3' };
}

const b64u = (s: string | Buffer) => Buffer.from(s).toString('base64url');
let cached: { token: string; exp: number; email: string } | null = null;

export async function gscToken(c: GscConfig, now = Date.now()): Promise<string> {
  if (cached && cached.email === c.email && cached.exp > now + 60_000) return cached.token;
  const iat = Math.floor(now / 1000);
  const unsigned = `${b64u(JSON.stringify({ alg: 'RS256', typ: 'JWT' }))}.${b64u(JSON.stringify({ iss: c.email, scope: GSC_SCOPE, aud: c.tokenUrl, iat, exp: iat + 3600 }))}`;
  const sig = createSign('RSA-SHA256').update(unsigned).sign(c.key).toString('base64url');
  const res = await fetch(c.tokenUrl, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer', assertion: `${unsigned}.${sig}` }) });
  const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
  if (!res.ok || !body.access_token) throw new Error(`Google sign-in failed (${res.status} ${body.error ?? ''} ${body.error_description ?? ''})`.trim());
  cached = { token: body.access_token, exp: now + (body.expires_in ?? 3600) * 1000, email: c.email };
  return body.access_token;
}
export function resetGscTokenForTests() { cached = null; }

async function call<T>(c: GscConfig, path: string, init: RequestInit = {}): Promise<T> {
  const token = await gscToken(c);
  const res = await fetch(`${c.api}/sites/${encodeURIComponent(c.site)}${path}`, { ...init, signal: AbortSignal.timeout(30_000),
    headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json', ...(init.headers as Record<string, string> | undefined) } });
  if (res.status === 403) throw new Error(`Search Console refused access (403): add ${c.email} as a user on ${c.site}`);
  if (!res.ok) throw new Error(`Search Console ${res.status}: ${(await res.text()).slice(0, 200)}`);
  const text = await res.text();
  return (text ? JSON.parse(text) : {}) as T;
}

export interface GscRow { keys: string[]; clicks: number; impressions: number; ctr: number; position: number }
export async function gscQuery(c: GscConfig, body: { startDate: string; endDate: string; dimensions: string[]; rowLimit?: number; type?: string }): Promise<GscRow[]> {
  return (await call<{ rows?: GscRow[] }>(c, '/searchAnalytics/query', { method: 'POST', body: JSON.stringify({ dataState: 'all', rowLimit: 1000, ...body }) })).rows ?? [];
}
export interface GscSitemap { path: string; lastSubmitted?: string; lastDownloaded?: string; isPending?: boolean; errors?: string | number; warnings?: string | number; contents?: { type: string; submitted?: string; indexed?: string }[] }
export async function gscSitemaps(c: GscConfig): Promise<GscSitemap[]> { return (await call<{ sitemap?: GscSitemap[] }>(c, '/sitemaps')).sitemap ?? []; }
export async function gscSubmitSitemap(c: GscConfig, url: string): Promise<void> { await call(c, `/sitemaps/${encodeURIComponent(url)}`, { method: 'PUT' }); }
