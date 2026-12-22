/**
 * Email warm-up ramp and deliverability guard, shared by buyer and supplier outreach.
 * Owner 17 Dec 2026: start 75 a day from 18 Dec, +5 a day (17:39 UTC); the 1,000/day Hostinger mailbox is split
 * 250 buyers, 250 suppliers, 250 kept for replies, the rest for site emails (17:54 UTC). The ramp holds automatically and
 * the owner is told if bounces pass 3%, spam complaints pass 0.1% or the mail server throttles.
 */
import type { AgentContext } from '../context.js';

export interface LinearRamp { startDate: string; start: number; perDay: number; max: number }
export interface RampHealth { maxBounceRate: number; maxComplaintRate: number; minSample: number; mailboxDailyLimit: number; mailboxReserve: number }
export interface RampHold { at: string; cap: number; reason: string }
/** Owner 21 Dec 12:58 UTC: buyers 600 a day, suppliers 200 (settings); no stream above 600. The shared 1,000/24h mailbox keeps 200 for replies and site emails. */
export const STREAM_HARD_CEILING = 600;
export const THROTTLE = /\b(421|450|451|452|454)\b|rate limit|too many|throttl|quota|sending limit|try again later/i;

export function linearCap(l: LinearRamp | undefined, held: RampHold | null | undefined, now: Date, fallback: number): number {
  let cap = fallback;
  if (l && now.getTime() >= new Date(`${l.startDate}T00:00:00Z`).getTime())
    cap = Math.min(l.max, l.start + l.perDay * Math.floor((now.getTime() - new Date(`${l.startDate}T00:00:00Z`).getTime()) / 86_400_000));
  if (held) cap = Math.min(cap, held.cap);
  return Math.max(0, Math.min(STREAM_HARD_CEILING, cap));
}

export function rampHealthProblem(h: { sent: number; bounces: number; complaints: number }, cfg: RampHealth): string | null {
  if (h.sent < cfg.minSample) return null;
  if (h.bounces / h.sent > cfg.maxBounceRate) return `bounce rate ${(100 * h.bounces / h.sent).toFixed(1)}% (limit ${(cfg.maxBounceRate * 100).toFixed(0)}%)`;
  if (h.complaints / h.sent > cfg.maxComplaintRate) return `spam complaints ${(100 * h.complaints / h.sent).toFixed(2)}% (limit ${(cfg.maxComplaintRate * 100).toFixed(1)}%)`;
  return null;
}

type Stream = 'buyer' | 'supplier';
const KEY: Record<Stream, string> = { buyer: 'buyer_outreach', supplier: 'supplier_outreach' };
const PROSPECT: Record<Stream, { col: string; table: string }> = { buyer: { col: 'buyer_prospect_id', table: 'buyer_prospects' }, supplier: { col: 'prospect_id', table: 'partner_prospects' } };

/** Last 7 days of one stream: sent, bounced and complained. */
export async function streamHealth(ctx: AgentContext, stream: Stream) {
  const p = PROSPECT[stream];
  return (await ctx.db.query(`SELECT
      (SELECT count(*) FROM outreach_log WHERE direction='out' AND status='sent' AND ${p.col} IS NOT NULL AND sent_at > now() - interval '7 days')::int sent,
      (SELECT count(*) FROM outreach_suppressions x WHERE x.reason='bounce' AND x.created_at > now() - interval '7 days' AND EXISTS (SELECT 1 FROM ${p.table} b WHERE b.contact_email=x.email))::int bounces,
      (SELECT count(*) FROM outreach_suppressions x WHERE x.reason='complaint' AND x.created_at > now() - interval '7 days' AND EXISTS (SELECT 1 FROM ${p.table} b WHERE b.contact_email=x.email))::int complaints`)).rows[0] as { sent: number; bounces: number; complaints: number };
}

export async function sentYesterday(ctx: AgentContext, stream: Stream): Promise<number> {
  return Number((await ctx.db.query(`SELECT count(*) n FROM outreach_log WHERE direction='out' AND status='sent' AND ${PROSPECT[stream].col} IS NOT NULL AND sent_at >= date_trunc('day', now()) - interval '1 day' AND sent_at < date_trunc('day', now())`)).rows[0].n);
}

/** Mailbox room left in the last 24 h after the reserve for replies (owner: 250). */
export async function mailboxRoom(ctx: AgentContext, h: RampHealth): Promise<number> {
  const all = Number((await ctx.db.query(`SELECT count(*) n FROM email_log WHERE status='sent' AND sent_at > now() - interval '24 hours'`)).rows[0].n);
  return h.mailboxDailyLimit - h.mailboxReserve - all;
}

/** Hold one stream's ramp at its current level and tell the owner once. Mutates s.rampHeld. */
export async function holdRamp(ctx: AgentContext, stream: Stream, s: { rampHeld?: RampHold | null }, cap: number, reason: string) {
  if (s.rampHeld) return;
  const held = { at: ctx.now.toISOString(), cap, reason };
  await ctx.db.query(`UPDATE system_settings SET value = value || jsonb_build_object('rampHeld', $1::jsonb), updated_at=now() WHERE key=$2`, [JSON.stringify(held), KEY[stream]]);
  s.rampHeld = held;
  await ctx.ownerAction({ kind: 'risk', service: 'outreach', urgency: 'urgent', title: `${stream === 'buyer' ? 'Buyer' : 'Supplier'} email ramp held at ${cap} a day: ${reason}`,
    reason: `To protect info@buysense.online from being marked as spam, ${stream} emails stay at ${cap} a day instead of rising by 5 a day. Cause: ${reason}.`,
    recommendedResponse: 'Admin → Procurement shows the numbers. Once the cause is fixed, "Resume ramp" there lets it rise again. A second sending domain or inbox costs money: ask for the exact price before buying.',
    dedupeKey: `${stream}-ramp-held-${held.at.slice(0, 10)}` });
}

/** Send runs left today: A37 sends at every run (every 15 minutes) from 06:00 to 22:59 UTC, so the day's room is spread evenly. */
export function sendRunsLeft(now: Date): number {
  const h = now.getUTCHours(); const m = now.getUTCMinutes();
  if (h < 6) return 17 * 4;
  return Math.max(1, Math.ceil(((22 - h) * 60 + (60 - m)) / 15));
}

const mxCache = new Map<string, boolean>();
let mxLookup: (domain: string) => Promise<boolean> = async (domain) => {
  const dns = await import('node:dns');
  const withTimeout = <T>(p: Promise<T>) => Promise.race([p, new Promise<T>((_, rej) => setTimeout(() => rej(new Error('timeout')), 5000))]);
  try { const mx = await withTimeout(dns.promises.resolveMx(domain)); if (mx.some((r) => r.exchange && r.exchange !== '.')) return true; } catch (e) { if (/timeout|ESERVFAIL|ETIMEOUT|ECONNREFUSED/i.test(String((e as Error).message))) return true; }
  try { await withTimeout(dns.promises.resolve4(domain)); return true; } catch (e) { return /timeout|ESERVFAIL|ETIMEOUT|ECONNREFUSED/i.test(String((e as Error).message)); }
};
export function setMxLookupForTests(f: ((domain: string) => Promise<boolean>) | null) { mxCache.clear(); if (f) mxLookup = f; }
/**
 * 22 Dec (bounce rate 4.2%, ramp held): the address's domain must accept mail (an MX record, or an A record as the fallback mail
 * host) before a first email. Dead or parked domains bounce. A DNS error that is not a clear "no such domain" lets the email go.
 */
export async function domainAcceptsMail(email: string): Promise<boolean> {
  const domain = email.split('@')[1]?.toLowerCase() ?? '';
  if (!domain) return false;
  if (!mxCache.has(domain)) mxCache.set(domain, await mxLookup(domain));
  return mxCache.get(domain)!;
}
