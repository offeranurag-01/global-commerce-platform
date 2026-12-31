/**
 * Real interest only (owner 25 Dec 2026, 6:09 PM IST: "not to send so many bulk emails without having real buyer or supplier
 * interest ... narrow it down so that our domain should not be flagged ... search for real enquiries and write email dont send
 * general emails"). While system_settings.interest_only.on is true:
 * - buyer emails (first emails and follow-ups) go only to leads whose need_level is in `levels` (default: 'asked' = the buyer
 *   itself posted a requirement or tender). General companies, and the testing, award and campaign streams that write to
 *   them, get nothing;
 * - supplier emails (first emails and follow-ups) go only to suppliers matched to a real request: a confirmed RFQ on our site,
 *   an open tender, or a buyer's posted requirement in their trade. General invitations get nothing;
 * - all emails of the day, hand-written ones included, stay under totalDaily; each automatic stream has its own limit (buyerDaily, supplierDaily), and stops for the day while its own emails of the last
 *   7 days bounced above bounceStop (once at least minSample were sent);
 * - both automatic streams also stop while ALL emails of the last 7 days (buyers and suppliers, every source) bounced above
 *   bounceStop (owner's card "Approve the new approach", 30 Dec 2026, 7:51 AM IST, point 5).
 * The owner sets the numbers (Admin settings, key interest_only). Hand-written emails from info@ are not touched.
 */
import type { AgentContext } from '../context.js';

export type InterestLevel = 'asked' | 'awarded';
export interface InterestOnly { on: boolean; totalDaily: number; buyerDaily: number; supplierDaily: number; bounceStop: number; minSample: number; levels: InterestLevel[] }
/** Owner 25 Dec 6:11 PM IST ("keep in between 100-150"): at most 150 emails a day in all, hand-written and automatic together;
 *  automatic buyers with a posted need up to 50, suppliers for a real buyer request up to 25; bounce stop 3% (suggested). */
export const INTEREST_ONLY_DEFAULTS: InterestOnly = { on: true, totalDaily: 150, buyerDaily: 50, supplierDaily: 25, bounceStop: 0.03, minSample: 20, levels: ['asked'] };
/** Supplier emails led by a real request are logged with this campaign, so their own bounces can be counted. */
export const SUPPLIER_REQUEST_CAMPAIGN = 'request';

// Tests written before 25 Dec cover the general streams: they run with this rule off (test/setup.ts); new tests switch it on.
let testOverride: boolean | null = null;
export function setInterestOnlyForTests(on: boolean | null): void { testOverride = on; }

const num = (v: unknown, d: number, min: number, max: number) => { const n = Number(v); return Number.isFinite(n) ? Math.min(max, Math.max(min, n)) : d; };

/** The rule as saved (missing row = off, so nothing changes until the migration's row is there). */
export async function interestOnly(db: AgentContext['db']): Promise<InterestOnly> {
  const v = (await db.query(`SELECT value FROM system_settings WHERE key='interest_only'`)).rows[0]?.value as Partial<InterestOnly> | undefined;
  const d = INTEREST_ONLY_DEFAULTS;
  const levels = Array.isArray(v?.levels) ? v!.levels.filter((l): l is InterestLevel => l === 'asked' || l === 'awarded') : d.levels;
  const out: InterestOnly = {
    on: testOverride ?? Boolean(v?.on),
    totalDaily: Math.floor(num(v?.totalDaily, d.totalDaily, 0, 1000)),
    buyerDaily: Math.floor(num(v?.buyerDaily, d.buyerDaily, 0, 600)),
    supplierDaily: Math.floor(num(v?.supplierDaily, d.supplierDaily, 0, 600)),
    bounceStop: num(v?.bounceStop, d.bounceStop, 0, 1),
    minSample: Math.floor(num(v?.minSample, d.minSample, 1, 10_000)),
    levels: levels.length ? levels : d.levels,
  };
  return out;
}

/** Stop while bounces / sent is above the stop level, once the sample is big enough. */
export function interestBounceStopped(h: { sent: number; bounces: number }, io: Pick<InterestOnly, 'bounceStop' | 'minSample'>): { stop: boolean; rate: number | null } {
  if (h.sent < io.minSample) return { stop: false, rate: null };
  const rate = h.bounces / h.sent;
  return { stop: rate > io.bounceStop, rate: Math.round(rate * 1000) / 10 };
}

/** Last 7 days of buyer emails to leads of the allowed levels, and how many of those addresses bounced. */
export async function buyerInterestHealth(db: AgentContext['db'], levels: InterestLevel[]): Promise<{ sent: number; bounces: number }> {
  const r = (await db.query(`SELECT count(*)::int sent, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email=l.to_email AND x.reason='bounce'))::int bounces
      FROM outreach_log l JOIN buyer_prospects p ON p.id=l.buyer_prospect_id
     WHERE l.direction='out' AND l.status='sent' AND l.sent_at > now() - interval '7 days' AND p.need_level = ANY($1::text[])`, [levels])).rows[0];
  return { sent: Number(r.sent), bounces: Number(r.bounces) };
}

/** Last 7 days of supplier emails led by a real request, and how many of those addresses bounced. */
export async function supplierInterestHealth(db: AgentContext['db']): Promise<{ sent: number; bounces: number }> {
  const r = (await db.query(`SELECT count(*)::int sent, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email=l.to_email AND x.reason='bounce'))::int bounces
      FROM outreach_log l WHERE l.prospect_id IS NOT NULL AND l.direction='out' AND l.status='sent' AND l.sent_at > now() - interval '7 days' AND l.campaign=$1`, [SUPPLIER_REQUEST_CAMPAIGN])).rows[0];
  return { sent: Number(r.sent), bounces: Number(r.bounces) };
}

/** Last 7 days of every email from info@ logged in outreach_log (buyers and suppliers, automatic and hand-found), and how many
 *  of those addresses bounced. Owner 30 Dec 2026 (point 5): automatic first emails stop whenever this is above bounceStop. */
export async function allOutreachHealth(db: AgentContext['db']): Promise<{ sent: number; bounces: number }> {
  const r = (await db.query(`SELECT count(*)::int sent, count(*) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email=l.to_email AND x.reason='bounce'))::int bounces
      FROM outreach_log l WHERE l.direction='out' AND l.status='sent' AND l.sent_at > now() - interval '7 days'`)).rows[0];
  return { sent: Number(r.sent), bounces: Number(r.bounces) };
}

/** Room left today under the total ceiling: every email sent today from info@, automatic (outreach_log) and hand-written (owner_outbox). */
export async function totalDailyRoom(db: AgentContext['db'], totalDaily: number): Promise<number> {
  const r = (await db.query(`SELECT
      (SELECT count(*) FROM outreach_log WHERE direction='out' AND status='sent' AND sent_at >= date_trunc('day', now()))::int auto,
      (SELECT count(*) FROM owner_outbox WHERE status='sent' AND sent_at >= date_trunc('day', now()))::int hand`)).rows[0];
  return Math.max(0, totalDaily - Number(r.auto) - Number(r.hand));
}
