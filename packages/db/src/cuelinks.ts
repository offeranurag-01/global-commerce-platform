import type pg from 'pg';
import type { CommissionRow } from '@gacp/core';

/**
 * Cuelinks Publisher API v3 (https://developers.cuelinks.com/docs).
 * Auth: `Authorization: Token <key>`; key is a scoped v3 key held only in CUELINKS_API_KEY.
 */
export const CUELINKS_BASE = 'https://developers.cuelinks.com/pub_api/v3';
export const CUELINKS_PROGRAMME = 'Cuelinks';
/** Hosts Cuelinks tracking links are served from (deep links and short links). */
export const CUELINKS_LINK_HOSTS = ['linksredirect.com', 'clnk.in'];

export interface CuelinksConfig { key: string; channelId: number | null; base: string }
export function cuelinksConfig(env: Record<string, string | undefined>): CuelinksConfig | null {
  if (!env.CUELINKS_API_KEY) return null;
  const ch = Number(env.CUELINKS_CHANNEL_ID);
  return { key: env.CUELINKS_API_KEY, channelId: Number.isInteger(ch) && ch > 0 ? ch : null, base: env.CUELINKS_API_BASE ?? CUELINKS_BASE };
}

export class CuelinksError extends Error { constructor(public status: number, message: string) { super(message); } }

async function call<T>(c: CuelinksConfig, method: 'GET' | 'POST', path: string, query?: Record<string, string | number | undefined>, body?: unknown): Promise<T> {
  const u = new URL(c.base + path);
  for (const [k, v] of Object.entries(query ?? {})) if (v !== undefined) u.searchParams.set(k, String(v));
  const res = await fetch(u, { method, headers: { Authorization: `Token ${c.key}`, Accept: 'application/json', ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined, signal: AbortSignal.timeout(20_000) });
  const text = await res.text();
  let json: unknown = null; try { json = JSON.parse(text); } catch { /* not JSON */ }
  if (!res.ok) {
    const msg = (json as { error?: string; message?: string } | null)?.error ?? (json as { message?: string } | null)?.message ?? text.slice(0, 200);
    throw new CuelinksError(res.status, `${res.status} ${String(msg).replaceAll(c.key, '***')}`);
  }
  return json as T;
}

export const cuelinksPing = (c: CuelinksConfig) => call<Record<string, unknown>>(c, 'GET', '/ping');
export const cuelinksCampaigns = (c: CuelinksConfig, q: string, perPage = 5) => call<{ data: { id: number; name: string }[] }>(c, 'GET', '/campaigns', { q, per_page: perPage });

export interface ConvertResult { tracking_url: string; affiliated: boolean; original_url: string; campaign: { id: number; name: string } | null }
export async function cuelinksConvert(c: CuelinksConfig, url: string, subid?: string): Promise<ConvertResult> {
  const r = await call<{ data: ConvertResult }>(c, 'POST', '/links/convert', undefined, { url, ...(c.channelId ? { channel_id: c.channelId } : {}), ...(subid ? { subid } : {}) });
  return r.data;
}

export interface CuelinksTxn { id: number | string; status: string; transaction_date: string; updated_at: string; sale_amount: string | null; user_commission: string | null; currency: string; sub_id: string | null; channel_id?: number | null; campaign_name?: string }
export async function cuelinksTransactionsSince(c: CuelinksConfig, updatedSince: string, maxPages = 20): Promise<CuelinksTxn[]> {
  const out: CuelinksTxn[] = [];
  for (let page = 1; page <= maxPages; page++) {
    const r = await call<{ data: CuelinksTxn[]; meta?: { next_page?: number | null } }>(c, 'GET', '/transactions', { updated_since: updatedSince, sort: 'updated_at', order: 'asc', page, per_page: 500 });
    out.push(...(r.data ?? []));
    if (!r.meta?.next_page) break;
  }
  return out;
}

/** Cuelinks statuses → our ledger (S23). Validated/payable/invoiced = approved; rejected = reversed. */
export function mapCuelinksStatus(s: string): CommissionRow['status'] | null {
  switch (s) {
    case 'pending': return 'pending';
    case 'validated': case 'payable': case 'invoice_raised': return 'approved';
    case 'paid': return 'paid';
    case 'rejected': return 'reversed';
    default: return null;
  }
}

/** Transactions for our channel only; rows with no commission value yet are left for the next sync. */
export function cuelinksToCommissions(txns: CuelinksTxn[], channelId: number | null): { rows: CommissionRow[]; skipped: number } {
  const rows: CommissionRow[] = []; let skipped = 0;
  for (const t of txns) {
    if (channelId && t.channel_id != null && Number(t.channel_id) !== channelId) { skipped++; continue; }
    const status = mapCuelinksStatus(t.status); const amount = t.user_commission == null ? null : Number(t.user_commission);
    if (!status || amount == null || !Number.isFinite(amount)) { skipped++; continue; }
    rows.push({ transactionId: String(t.id), status, amount, currency: (t.currency || 'INR').toUpperCase(), saleAmount: t.sale_amount == null ? null : Number(t.sale_amount), eventAt: new Date(t.transaction_date), subId: t.sub_id || null });
  }
  return { rows, skipped };
}

/** The seeded "Cuelinks" programme row (created if missing). Status is never changed here. */
export async function ensureCuelinksProgramme(db: pg.Pool): Promise<{ id: string; status: string }> {
  const r = await db.query(`INSERT INTO affiliate_programmes (name, kind, programme_url, checks)
      VALUES ($1,'network','https://www.cuelinks.com','{"integration":"cuelinks"}'::jsonb)
    ON CONFLICT (name) DO UPDATE SET checks = affiliate_programmes.checks || '{"integration":"cuelinks"}'::jsonb
    RETURNING id, status`, [CUELINKS_PROGRAMME]);
  return r.rows[0];
}

/** Called only after a successful live API call: the programme becomes 'integrated' unless an admin suspended or rejected it. */
export async function markCuelinksIntegrated(db: pg.Pool, channelId: number | null): Promise<string> {
  const p = await ensureCuelinksProgramme(db);
  await db.query(`UPDATE affiliate_programmes SET status = CASE WHEN status IN ('suspended','rejected') THEN status ELSE 'integrated' END,
      api_available = true, verified_at = now(), updated_at = now(),
      checks = checks || jsonb_build_object('cuelinks_channel_id', $2::int, 'api_verified_at', now())
    WHERE id=$1`, [p.id, channelId]);
  // A47's requirement "network reporting API configured" is now met by a verified API.
  const note = 'commission report imported or network reporting API configured';
  await db.query(`INSERT INTO system_settings (key, value) VALUES ('satisfied_requirements', jsonb_build_array($1::text))
    ON CONFLICT (key) DO UPDATE SET value = CASE WHEN system_settings.value ? $1 THEN system_settings.value ELSE system_settings.value || jsonb_build_array($1::text) END`, [note]);
  return p.id;
}
