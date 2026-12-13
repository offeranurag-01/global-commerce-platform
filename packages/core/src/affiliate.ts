import { parseCsv } from './feeds.js';

/**
 * Tracked-link validation and commission report parsing (S6, S23).
 * Link building itself is in affiliate-links.ts.
 */

function hostMatches(host: string, allowed: string[]): boolean {
  const h = host.toLowerCase();
  return allowed.some((a) => { const x = a.toLowerCase().replace(/^\*\./, ''); return h === x || h.endsWith(`.${x}`); });
}

export type LinkCheck = { ok: true; url: string } | { ok: false; reason: string };

/** Checks a stored tracked link: https, no credentials, and (when hosts are known) on an allowed host. */
export function validateTrackedUrl(url: string, allowedHosts: string[] | null): LinkCheck {
  let u: URL;
  try { u = new URL(url); } catch { return { ok: false, reason: 'not a valid URL' }; }
  if (u.protocol !== 'https:') return { ok: false, reason: 'not https' };
  if (u.username || u.password) return { ok: false, reason: 'credentials in URL' };
  if (allowedHosts && allowedHosts.length && !hostMatches(u.hostname, allowedHosts)) return { ok: false, reason: `host ${u.hostname} is not allowed for this programme` };
  return { ok: true, url: u.toString() };
}

/** Hosts a tracked link may live on: the merchant allowlist plus the network host of the template. */
export function trackedLinkHosts(template: string, merchantHosts: string[]): string[] {
  const hosts = [...merchantHosts];
  if (template !== '{url}') {
    try { hosts.push(new URL(template.replace(/\{[a-zA-Z]+\}/g, 'x')).hostname); } catch { /* template without a fixed host */ }
  }
  return hosts;
}

// ─── Commission reports (A47) ───

export type CommissionStatus = 'pending' | 'approved' | 'reversed' | 'paid';
export interface CommissionRow { transactionId: string; status: CommissionStatus; amount: number; currency: string; saleAmount: number | null; eventAt: Date; subId: string | null }

/** Column names used by common networks' transaction exports (Awin, Impact, CJ, Rakuten, ShareASale, Admitad, Cuelinks). */
export const COMMISSION_COLUMNS: Record<keyof CommissionRow, string[]> = {
  transactionId: ['transaction id', 'transaction_id', 'id', 'action id', 'commission id', 'order id', 'conversion id'],
  status: ['status', 'commission status', 'commissionstatus', 'action status', 'state'],
  amount: ['commission', 'commission amount', 'commissionamount', 'payout', 'earnings', 'publisher commission'],
  currency: ['currency', 'commission currency', 'currency code'],
  saleAmount: ['sale amount', 'saleamount', 'order value', 'sale value', 'amount'],
  eventAt: ['transaction date', 'transactiondate', 'date', 'action date', 'event date', 'click date', 'created'],
  subId: ['clickref', 'click ref', 'subid', 'sub id', 'subid1', 'sid', 'u1', 'sub_id', 'epi'],
};

const STATUS_MAP: [RegExp, CommissionStatus][] = [
  [/^(paid|settled|payment sent)$/, 'paid'],
  [/^(declined|rejected|reversed|cancel+ed|void|deleted|returned|corrected)$/, 'reversed'],
  [/^(approved|locked|confirmed|validated|closed|extended|available)$/, 'approved'],
  [/^(pending|open|new|on hold|unconfirmed|in review)$/, 'pending'],
];
export function normaliseCommissionStatus(s: string): CommissionStatus | null {
  const v = s.trim().toLowerCase();
  for (const [re, st] of STATUS_MAP) if (re.test(v)) return st;
  return null;
}

function num(s: string | undefined): number | null {
  if (s == null || s.trim() === '') return null;
  const cleaned = s.replace(/[^\d.,-]/g, '');
  const n = Number(/,\d{2}$/.test(cleaned) && !cleaned.includes('.') ? cleaned.replace(',', '.') : cleaned.replace(/,/g, ''));
  return Number.isFinite(n) ? n : null;
}

export function parseCommissionReport(csv: string, defaultCurrency: string): { rows: CommissionRow[]; errors: string[] } {
  const records = parseCsv(csv);
  const rows: CommissionRow[] = []; const errors: string[] = [];
  if (!records.length) return { rows, errors: ['report is empty'] };
  const headers = Object.keys(records[0]);
  const col = (k: keyof CommissionRow) => headers.find((h) => COMMISSION_COLUMNS[k].includes(h.trim().toLowerCase()));
  const c = Object.fromEntries((Object.keys(COMMISSION_COLUMNS) as (keyof CommissionRow)[]).map((k) => [k, col(k)])) as Record<keyof CommissionRow, string | undefined>;
  for (const k of ['transactionId', 'status', 'amount', 'eventAt'] as const) if (!c[k]) return { rows, errors: [`no column for ${k} (looked for: ${COMMISSION_COLUMNS[k].join(', ')})`] };
  records.forEach((r, i) => {
    const line = i + 2;
    const id = (r[c.transactionId!] ?? '').trim();
    const status = normaliseCommissionStatus(r[c.status!] ?? '');
    const amount = num(r[c.amount!]);
    const when = new Date((r[c.eventAt!] ?? '').trim());
    const currency = ((c.currency && r[c.currency]) || defaultCurrency).trim().toUpperCase();
    if (!id) return void errors.push(`line ${line}: missing transaction id`);
    if (!status) return void errors.push(`line ${line}: unknown status "${r[c.status!]}"`);
    if (amount == null || amount < 0) return void errors.push(`line ${line}: invalid commission amount`);
    if (Number.isNaN(when.getTime())) return void errors.push(`line ${line}: invalid date`);
    if (!/^[A-Z]{3}$/.test(currency)) return void errors.push(`line ${line}: invalid currency`);
    rows.push({ transactionId: id.slice(0, 200), status, amount, currency, saleAmount: c.saleAmount ? num(r[c.saleAmount]) : null, eventAt: when, subId: c.subId ? (r[c.subId] ?? '').trim().slice(0, 100) || null : null });
  });
  return { rows, errors };
}
