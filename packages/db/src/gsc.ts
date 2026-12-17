/**
 * Google Search Console API (read search analytics, list/submit sitemaps) with a service account.
 * The owner adds the service account email as a user on the property; the JSON key lives only in the
 * GOOGLE_SEARCH_CONSOLE_CREDENTIALS env var (raw JSON or base64 of it). Never logged.
 */
import { createSign, createDecipheriv, createCipheriv, randomBytes } from 'node:crypto';
import type pg from 'pg';

export interface GscConfig { email: string; key: string; site: string; tokenUrl: string; api: string;
  /** Owner's own Google sign-in (17 Dec 2026: Search Console would not accept the service account, "email not found"). */
  oauth?: { clientId: string; clientSecret: string; refreshToken: string } }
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
  if (c.oauth) {
    const res = await fetch(c.tokenUrl, { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({ grant_type: 'refresh_token', refresh_token: c.oauth.refreshToken, client_id: c.oauth.clientId, client_secret: c.oauth.clientSecret }) });
    const body = (await res.json().catch(() => ({}))) as { access_token?: string; expires_in?: number; error?: string; error_description?: string };
    if (!res.ok || !body.access_token) throw new Error(`Google sign-in failed (${res.status} ${body.error ?? ''} ${body.error_description ?? ''}): reconnect Search Console in Admin`.trim());
    cached = { token: body.access_token, exp: now + (body.expires_in ?? 3600) * 1000, email: c.email };
    return body.access_token;
  }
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
  if (res.status === 403) throw new Error(`Search Console refused access (403): ${c.oauth ? `the connected Google account has no access to ${c.site}` : `add ${c.email} as a user on ${c.site}`}`);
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

// ─── Owner's Google sign-in (OAuth) ───
// Env: GOOGLE_OAUTH_CLIENT_ID / GOOGLE_OAUTH_CLIENT_SECRET (a "Web application" OAuth client in the owner's Google Cloud project,
// redirect URI <SITE_URL>/api/gsc/oauth/callback). The refresh token is stored encrypted (APP_ENCRYPTION_KEY) in system_settings.gsc_oauth.
const encKey = (env: Record<string, string | undefined>) => {
  const b = Buffer.from(env.APP_ENCRYPTION_KEY ?? '', 'base64');
  if (b.length !== 32) throw new Error('APP_ENCRYPTION_KEY must be 32 bytes base64');
  return b;
};
export function sealSecret(env: Record<string, string | undefined>, plain: string): string {
  const iv = randomBytes(12); const c = createCipheriv('aes-256-gcm', encKey(env), iv);
  const enc = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return `v1.${iv.toString('base64')}.${c.getAuthTag().toString('base64')}.${enc.toString('base64')}`;
}
export function openSecret(env: Record<string, string | undefined>, blob: string): string {
  const [v, iv, tag, data] = blob.split('.');
  if (v !== 'v1' || !iv || !tag || !data) throw new Error('bad ciphertext');
  const d = createDecipheriv('aes-256-gcm', encKey(env), Buffer.from(iv, 'base64')); d.setAuthTag(Buffer.from(tag, 'base64'));
  return Buffer.concat([d.update(Buffer.from(data, 'base64')), d.final()]).toString('utf8');
}
export const gscRedirectUri = (env: Record<string, string | undefined>) => `${(env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '')}/api/gsc/oauth/callback`;
export function gscOauthUrl(env: Record<string, string | undefined>, state: string): string | null {
  if (!env.GOOGLE_OAUTH_CLIENT_ID || !env.GOOGLE_OAUTH_CLIENT_SECRET) return null;
  return `${env.GOOGLE_OAUTH_AUTH_URL ?? 'https://accounts.google.com/o/oauth2/v2/auth'}?${new URLSearchParams({ client_id: env.GOOGLE_OAUTH_CLIENT_ID, redirect_uri: gscRedirectUri(env),
    response_type: 'code', scope: GSC_SCOPE, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true', state })}`;
}
/** Exchanges the one-time code and stores the refresh token encrypted. */
export async function gscOauthFinish(db: pg.Pool, env: Record<string, string | undefined>, code: string): Promise<void> {
  const res = await fetch(env.GOOGLE_OAUTH_TOKEN_URL ?? 'https://oauth2.googleapis.com/token', { method: 'POST', signal: AbortSignal.timeout(20_000), headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: gscRedirectUri(env), client_id: env.GOOGLE_OAUTH_CLIENT_ID ?? '', client_secret: env.GOOGLE_OAUTH_CLIENT_SECRET ?? '' }) });
  const body = (await res.json().catch(() => ({}))) as { refresh_token?: string; error?: string; error_description?: string };
  if (!res.ok || !body.refresh_token) throw new Error(`Google did not return a refresh token (${res.status} ${body.error ?? ''} ${body.error_description ?? ''})`.trim());
  await db.query(`INSERT INTO system_settings (key, value) VALUES ('gsc_oauth', $1::jsonb) ON CONFLICT (key) DO UPDATE SET value=EXCLUDED.value, updated_at=now()`,
    [JSON.stringify({ refresh: sealSecret(env, body.refresh_token), connectedAt: new Date().toISOString() })]);
  resetGscTokenForTests();
}
/** The owner's Google sign-in when connected, else the service account. */
export async function gscConfigFor(db: pg.Pool | pg.PoolClient, env: Record<string, string | undefined>): Promise<GscConfig | null> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key='gsc_oauth'`).catch(() => ({ rows: [] as { value: { refresh?: string } }[] }))).rows[0]?.value;
  if (v?.refresh && env.GOOGLE_OAUTH_CLIENT_ID && env.GOOGLE_OAUTH_CLIENT_SECRET) {
    let site = env.GSC_SITE_URL?.trim() || 'sc-domain:buysense.online';
    if (!site.startsWith('sc-domain:') && !site.endsWith('/')) site += '/';
    return { email: 'owner-google-signin', key: '', site, tokenUrl: env.GOOGLE_OAUTH_TOKEN_URL ?? 'https://oauth2.googleapis.com/token', api: env.GSC_API_BASE ?? 'https://www.googleapis.com/webmasters/v3',
      oauth: { clientId: env.GOOGLE_OAUTH_CLIENT_ID, clientSecret: env.GOOGLE_OAUTH_CLIENT_SECRET, refreshToken: openSecret(env, v.refresh) } };
  }
  return gscConfig(env);
}
