import type pg from 'pg';
import type { CommissionRow } from '@gacp/core';

/**
 * Admitad (Mitgo) Publisher API, https://developers.mitgo.com.
 * Env only: ADMITAD_CLIENT_ID, ADMITAD_CLIENT_SECRET (Admitad → Settings → API / credentials),
 * optional ADMITAD_WEBSITE_ID (ad space id; otherwise the active ad space whose URL is our domain).
 * Connected programmes become "Admitad: <name>" programmes whose link template is the programme's
 * public gotolink with ulp= (the same link Admitad shows in its dashboard). Product feeds are not imported yet.
 */
export const ADMITAD_API = 'https://api.admitad.com';
export const ADMITAD_SCOPES = ['advcampaigns_for_website', 'websites', 'statistics', 'deeplink_generator'];

export interface AdmitadConfig { clientId: string; secret: string; websiteId: number | null; api: string; siteHost: string }
export function admitadConfig(env: Record<string, string | undefined>): AdmitadConfig | null {
  if (!env.ADMITAD_CLIENT_ID || !env.ADMITAD_CLIENT_SECRET) return null;
  const w = Number(env.ADMITAD_WEBSITE_ID);
  let siteHost = 'buysense.online';
  try { if (env.SITE_URL) siteHost = new URL(env.SITE_URL).hostname.replace(/^www\./, ''); } catch { /* default */ }
  return { clientId: env.ADMITAD_CLIENT_ID, secret: env.ADMITAD_CLIENT_SECRET, websiteId: Number.isInteger(w) && w > 0 ? w : null, api: env.ADMITAD_API_BASE ?? ADMITAD_API, siteHost };
}

const scrub = (s: string, c: AdmitadConfig) => s.replaceAll(c.secret, '***');

/** Scopes the last token was actually granted (shown by the self-test). */
export let admitadGrantedScopes = '';
export async function admitadToken(c: AdmitadConfig): Promise<string> {
  const body = new URLSearchParams({ grant_type: 'client_credentials', client_id: c.clientId, scope: ADMITAD_SCOPES.join(' ') });
  const res = await fetch(`${c.api}/token/`, { method: 'POST', body, signal: AbortSignal.timeout(20_000),
    headers: { Authorization: `Basic ${Buffer.from(`${c.clientId}:${c.secret}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' } });
  const text = await res.text();
  if (!res.ok) throw new Error(scrub(`token ${res.status} ${text.slice(0, 200)}`, c));
  const t = JSON.parse(text) as { access_token?: string; scope?: string };
  admitadGrantedScopes = t.scope ?? '';
  if (!t.access_token) throw new Error('token response without access_token');
  return t.access_token;
}

async function get<T>(c: AdmitadConfig, token: string, path: string, q: Record<string, string | number> = {}): Promise<T> {
  const u = new URL(c.api + path);
  for (const [k, v] of Object.entries(q)) u.searchParams.set(k, String(v));
  const res = await fetch(u, { headers: { Authorization: `Bearer ${token}`, Accept: 'application/json' }, signal: AbortSignal.timeout(30_000) });
  const text = await res.text();
  if (!res.ok) throw new Error(scrub(`${path} ${res.status} ${text.slice(0, 200)}`, c).replaceAll(token, '***'));
  return JSON.parse(text) as T;
}

/** The ad space to use: ADMITAD_WEBSITE_ID, or the active ad space on our domain. */
export async function admitadWebsite(c: AdmitadConfig, token: string): Promise<{ id: number; name: string; site_url?: string }> {
  // A configured ad space id is used directly: the websites list can come back empty for some accounts/scopes.
  if (c.websiteId) return { id: c.websiteId, name: `ad space ${c.websiteId}` };
  type W = { id: number; name: string; site_url?: string; status?: string };
  let list = (await get<{ results: W[] }>(c, token, '/websites/v2/', { limit: 100 })).results ?? [];
  if (!list.length) list = (await get<{ results: W[] }>(c, token, '/websites/', { limit: 100 }).catch(() => ({ results: [] as W[] }))).results ?? [];
  const hostOf = (u?: string) => { const s = (u ?? '').trim(); try { return new URL(/^https?:\/\//i.test(s) ? s : `https://${s}`).hostname.replace(/^www\./, '').toLowerCase(); } catch { return ''; } };
  const onDomain = list.filter((w) => hostOf(w.site_url) === c.siteHost || w.name?.trim().toLowerCase() === c.siteHost.split('.')[0]);
  const pick = c.websiteId ? list.find((w) => Number(w.id) === c.websiteId)
    : onDomain.find((w) => /^(active|activated)$/i.test(w.status ?? 'active')) ?? (onDomain.length === 1 ? onDomain[0] : undefined) ?? (list.length === 1 ? list[0] : undefined);
  if (!pick) {
    const seen = list.map((w) => `${w.id} "${w.name}" ${w.site_url ?? '?'} [${w.status ?? '?'}]`).join('; ') || 'none returned';
    throw new Error(c.websiteId ? `ad space ${c.websiteId} not in this account (ad spaces: ${seen})` : `no ad space for ${c.siteHost} (ad spaces: ${seen}); set ADMITAD_WEBSITE_ID`);
  }
  return pick;
}

export interface AdmitadProgramme { id: number; name: string; site_url?: string; gotolink?: string; connection_status?: string; connected?: boolean; status?: string; currency?: string; regions?: { region: string }[] }
export async function admitadConnectedProgrammes(c: AdmitadConfig, token: string, websiteId: number): Promise<AdmitadProgramme[]> {
  const out: AdmitadProgramme[] = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const r = await get<{ results: AdmitadProgramme[]; _meta?: { count?: number } }>(c, token, `/advcampaigns/website/${websiteId}/`, { connection_status: 'active', limit: 500, offset });
    out.push(...(r.results ?? []));
    if ((r.results ?? []).length < 500) break;
  }
  return out.filter((p) => p.connected !== false && (p.connection_status ?? 'active') === 'active');
}

export interface AdmitadAction { action_id: number | string; status: string; payment: number | string | null; currency: string; cart?: number | string | null; action_date: string; subid?: string | null; advcampaign_id: number; paid?: number | boolean; status_updated?: string }
const dmy = (d: Date) => `${String(d.getUTCDate()).padStart(2, '0')}.${String(d.getUTCMonth() + 1).padStart(2, '0')}.${d.getUTCFullYear()}`;
const dmyhms = (d: Date) => `${dmy(d)} ${d.toISOString().slice(11, 19)}`;
/** Actions whose status changed since `since` (first run: actions of the last 90 days). */
export async function admitadActions(c: AdmitadConfig, token: string, websiteId: number, since: Date | null, now: Date): Promise<AdmitadAction[]> {
  const q: Record<string, string | number> = since ? { status_updated_start: dmyhms(since), status_updated_end: dmyhms(now) } : { date_start: dmy(new Date(now.getTime() - 90 * 86400_000)), date_end: dmy(now) };
  q.website = websiteId;
  const out: AdmitadAction[] = [];
  for (let offset = 0; offset < 50_000; offset += 500) {
    const r = await get<{ results: AdmitadAction[] }>(c, token, '/statistics/actions/', { ...q, limit: 500, offset });
    out.push(...(r.results ?? []));
    if ((r.results ?? []).length < 500) break;
  }
  return out;
}

export function mapAdmitadStatus(a: Pick<AdmitadAction, 'status' | 'paid'>): CommissionRow['status'] | null {
  switch (a.status) {
    case 'pending': case 'approved_but_stalled': return 'pending';
    case 'approved': case 'confirmed': return a.paid ? 'paid' : 'approved';
    case 'declined': return 'reversed';
    default: return null;
  }
}

export function admitadToCommissions(actions: AdmitadAction[]): { byCampaign: Map<number, CommissionRow[]>; skipped: number } {
  const byCampaign = new Map<number, CommissionRow[]>(); let skipped = 0;
  for (const a of actions) {
    const status = mapAdmitadStatus(a); const amount = a.payment == null ? NaN : Number(a.payment);
    if (!status || !Number.isFinite(amount)) { skipped++; continue; }
    const row: CommissionRow = { transactionId: String(a.action_id), status, amount, currency: (a.currency || 'USD').toUpperCase(),
      saleAmount: a.cart == null ? null : Number(a.cart), eventAt: new Date(a.action_date.replace(' ', 'T') + (a.action_date.includes('Z') ? '' : 'Z')), subId: a.subid || null };
    const l = byCampaign.get(a.advcampaign_id) ?? []; l.push(row); byCampaign.set(a.advcampaign_id, l);
  }
  return { byCampaign, skipped };
}

const host = (u?: string) => { try { return u ? new URL(u).hostname.replace(/^www\./, '').toLowerCase() : null; } catch { return null; } };
/** gotolink + ulp: the programme's own public tracking link pointing at the product page. */
export function admitadTemplate(gotolink: string): string | null {
  try { const u = new URL(gotolink); if (u.protocol !== 'https:' && u.protocol !== 'http:') return null; u.protocol = 'https:'; u.search = ''; return `${u.toString()}?ulp={encodedUrl}&subid={subId}`; } catch { return null; }
}

/** Connected programmes → approved programmes + templates; ones no longer connected are suspended. */
export async function syncAdmitadProgrammes(db: pg.Pool, list: AdmitadProgramme[]): Promise<{ connected: number; created: number; suspended: number; noLink: number }> {
  let created = 0, noLink = 0; const ids: string[] = [];
  for (const p of list) {
    ids.push(String(p.id));
    const cur = /^[A-Z]{3}$/.test(p.currency ?? '') ? p.currency! : null;
    const countries = (p.regions ?? []).map((r) => r.region).filter((r) => /^[A-Z]{2}$/.test(r));
    const valid = countries.length ? (await db.query(`SELECT array_agg(code) c FROM countries WHERE code = ANY($1)`, [countries])).rows[0].c ?? [] : [];
    const existing = (await db.query(`SELECT id FROM affiliate_programmes WHERE checks->>'admitad_id'=$1`, [String(p.id)])).rows[0];
    let id: string;
    if (existing) {
      id = existing.id;
      await db.query(`UPDATE affiliate_programmes SET programme_url=$2, payout_currency=coalesce($3, payout_currency), api_available=true,
          countries = CASE WHEN cardinality($4::char(2)[]) = 0 THEN countries ELSE $4::char(2)[] END,
          status = CASE WHEN status IN ('suspended','rejected','integrated') AND NOT (status='suspended' AND checks->>'admitad_auto_suspended'='true') THEN status ELSE 'approved' END,
          checks = checks - 'admitad_auto_suspended', updated_at=now() WHERE id=$1`, [id, p.site_url ?? null, cur, valid]);
    } else {
      const r = await db.query(`INSERT INTO affiliate_programmes (name, kind, status, programme_url, payout_currency, countries, api_available, checks)
          VALUES ($1,'network','approved',$2,$3,$4::char(2)[],true, jsonb_build_object('integration','admitad','admitad_id',$5::text))
        ON CONFLICT (name) DO UPDATE SET checks = affiliate_programmes.checks || jsonb_build_object('integration','admitad','admitad_id',$5::text) RETURNING id`,
        [`Admitad: ${p.name}`.slice(0, 200), p.site_url ?? null, cur, valid, String(p.id)]);
      id = r.rows[0].id; created++;
    }
    const tpl = p.gotolink ? admitadTemplate(p.gotolink) : null; const h = host(p.site_url);
    if (!tpl || !h) { noLink++; continue; }
    await db.query(`INSERT INTO affiliate_link_templates (programme_id, country_code, template, allowed_hosts) VALUES ($1, NULL, $2, $3)
      ON CONFLICT (programme_id, country_code) DO UPDATE SET template=EXCLUDED.template, allowed_hosts=EXCLUDED.allowed_hosts`, [id, tpl, [h]]);
  }
  const gone = await db.query(`UPDATE affiliate_programmes SET status='suspended', checks = checks || '{"admitad_auto_suspended":true}'::jsonb, updated_at=now()
      WHERE checks->>'integration'='admitad' AND status IN ('approved','integrated','provisional') AND NOT (checks->>'admitad_id' = ANY($1::text[]))`, [ids]);
  return { connected: list.length, created, suspended: gone.rowCount ?? 0, noLink };
}
