import type pg from 'pg';
import { sendMail } from './mail.js';

/**
 * Owner 19 Dec 2026 ("All emails should go with info@buysense"): sends one-to-one emails the owner asked for, queued in
 * owner_outbox by the "Send email from info@" workflow, through the site mailer (info@buysense.online). A few per run;
 * the mailer's daily limit still applies. Opted-out addresses are never emailed.
 */
/** Owner 31 Dec 2026, 5:27 PM IST (card "8 an hour, open requirements only"): the sender itself sends at most this many queued
 *  emails an hour, replies first, the rest wait for the next run. Admin setting owner_outbox_per_hour {perHour} changes it (1-20).
 *  The window is 55 minutes so the hourly run is never blocked by its own last run. */
export const OUTBOX_PER_HOUR = 8;
export async function outboxPerHour(db: pg.Pool): Promise<number> {
  const v = Number((await db.query(`SELECT value FROM system_settings WHERE key='owner_outbox_per_hour'`)).rows[0]?.value?.perHour);
  return Number.isInteger(v) && v >= 1 && v <= 20 ? v : OUTBOX_PER_HOUR;
}

/** 23 Dec: replies to people who wrote to us first, then live-deal emails, then the rest, then bulk invitations. */
export const OUTBOX_PRIORITIES = ['reply', 'deal', 'normal', 'bulk'] as const;
const OUTBOX_ORDER = `CASE priority WHEN 'reply' THEN 0 WHEN 'deal' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END, created_at`;

/** Queue length and timing for Admin (23 Dec). */
export async function ownerOutboxStatus(db: pg.Pool, perRunArg?: number) {
  const perRun = perRunArg ?? await outboxPerHour(db);
  const q = (await db.query(`SELECT priority, count(*)::int n, min(created_at) oldest FROM owner_outbox WHERE status='queued' GROUP BY priority`)).rows as { priority: string; n: number; oldest: string }[];
  const queued = q.reduce((a, r) => a + r.n, 0);
  const last = (await db.query(`SELECT max(sent_at) last_sent, count(*) FILTER (WHERE sent_at > now() - interval '24 hours')::int sent24h,
      count(*) FILTER (WHERE status='failed' AND created_at > now() - interval '24 hours')::int failed24h FROM owner_outbox`)).rows[0];
  // A36 runs hourly at :45 UTC and sends up to perRun (5 an hour, 31 Dec); the last queued email leaves after ceil(queued / perRun) runs.
  return { queued, byPriority: q, perRun, runsToClear: Math.ceil(queued / perRun), lastSentAt: last.last_sent, sent24h: last.sent24h, failed24h: last.failed24h };
}

/**
 * 23 Dec (owner's 421-email audit): one row per owner-outbox email in the last `hours`, read only. "bounced" and
 * "optedOut" come from outreach_suppressions (A18 files bounces there); a reply to these emails is NOT matched
 * automatically, so it is never shown here. Accepted by the mail server is not proof of inbox placement.
 */
export async function ownerOutboxRows(db: pg.Pool, hours = 48) {
  const h = Math.min(Math.max(Math.round(hours) || 48, 1), 24 * 14);
  return (await db.query(`SELECT o.id, o.created_at, o.to_email, o.subject, o.requested_by, o.priority, o.status, o.sent_at, o.error,
        s.reason suppressed_reason, s.created_at suppressed_at
      FROM owner_outbox o LEFT JOIN outreach_suppressions s ON s.email = lower(o.to_email)
      WHERE o.created_at > now() - make_interval(hours => $1) ORDER BY o.created_at DESC LIMIT 500`, [h])).rows.map((r) => ({
    id: r.id, createdAt: r.created_at, to: r.to_email, subject: r.subject, requestedBy: r.requested_by, priority: r.priority, status: r.status,
    sentAt: r.sent_at, error: r.error, bounced: r.suppressed_reason === 'bounce', optedOut: ['opt_out', 'replied_stop', 'complaint'].includes(r.suppressed_reason),
    suppressedAt: r.suppressed_at }));
}

export async function sendOwnerOutbox(db: pg.Pool, env: Record<string, string | undefined>, limit = 20): Promise<{ sent: number; failed: number; waiting?: number }> {
  const perHour = await outboxPerHour(db);
  const recent = (await db.query(`SELECT count(*)::int n FROM owner_outbox WHERE sent_at > now() - interval '55 minutes'`)).rows[0].n as number;
  limit = Math.max(0, Math.min(limit, perHour - recent));
  if (!limit) return { sent: 0, failed: 0, waiting: (await db.query(`SELECT count(*)::int n FROM owner_outbox WHERE status='queued'`)).rows[0].n };
  const rows = (await db.query(`UPDATE owner_outbox SET status='failed', error='sending' WHERE id IN (
      SELECT id FROM owner_outbox WHERE status='queued' ORDER BY ${OUTBOX_ORDER} LIMIT $1 FOR UPDATE SKIP LOCKED) RETURNING id, to_email, cc, subject, body, priority, created_at, from_name`, [limit])).rows
    // RETURNING has no order of its own, so send in priority order here too.
    .sort((a, b) => OUTBOX_PRIORITIES.indexOf(a.priority) - OUTBOX_PRIORITIES.indexOf(b.priority) || +new Date(a.created_at) - +new Date(b.created_at));
  let sent = 0, failed = 0;
  for (const r of rows) {
    const all = [r.to_email, ...(r.cc as string[])].map((e: string) => e.toLowerCase());
    const blocked = (await db.query(`SELECT email FROM outreach_suppressions WHERE email = ANY($1::text[])`, [all])).rows.map((x) => x.email);
    if (blocked.includes(String(r.to_email).toLowerCase())) { await db.query(`UPDATE owner_outbox SET error='recipient opted out' WHERE id=$1`, [r.id]); failed++; continue; }
    const res = await sendMail(db, env, { kind: 'owner_message', to: r.to_email, cc: (r.cc as string[]).filter((e) => !blocked.includes(e.toLowerCase())), subject: r.subject, text: r.body, relatedId: r.id, fromName: r.from_name });
    if (res.status === 'sent') { await db.query(`UPDATE owner_outbox SET status='sent', error=NULL, sent_at=now() WHERE id=$1`, [r.id]); sent++; }
    else if (res.status === 'skipped' && /daily send limit/.test(res.error)) await db.query(`UPDATE owner_outbox SET status='queued', error=NULL WHERE id=$1`, [r.id]); // try next run
    else { await db.query(`UPDATE owner_outbox SET error=$2 WHERE id=$1`, [r.id, res.error.slice(0, 300)]); failed++; }
  }
  return { sent, failed };
}

/** 23 Dec (owner's audit): page views by path, find-it / RFQ requests, opt-out timing. Read only. See GET /admin/evidence. */
export async function auditEvidence(db: pg.Pool, days = 7, path = '/rfq/new') {
  const d = Math.min(Math.max(Math.round(days) || 7, 1), 90);
  const one = (/^\/[a-z0-9/_-]{0,190}$/i.test(path) ? path : '/rfq/new').replace(/\/+$/, '') || '/';
  const pages = (await db.query(`SELECT path, sum(views)::int views FROM page_views_daily WHERE day >= current_date - $1::int
    AND path NOT LIKE '/p/%' GROUP BY path ORDER BY 2 DESC LIMIT 80`, [d])).rows;
  const requests = (await db.query(`SELECT kind, source, count(*)::int total, count(*) FILTER (WHERE confirmed_at IS NOT NULL)::int confirmed,
      count(DISTINCT lower(email::text))::int people, max(created_at) latest
    FROM shopping_requests WHERE created_at > now() - make_interval(days => $1) GROUP BY 1, 2 ORDER BY 1, 2`, [d])).rows;
  const optOuts = (await db.query(`WITH s AS (
      SELECT x.email, x.reason, x.created_at,
        (SELECT max(l.sent_at) FROM outreach_log l WHERE l.to_email = x.email AND l.direction='out' AND l.status='sent' AND l.sent_at <= x.created_at) last_out
      FROM outreach_suppressions x WHERE x.reason IN ('opt_out','replied_stop','complaint') AND x.created_at > now() - make_interval(days => $1))
    SELECT reason,
      count(*) FILTER (WHERE last_out IS NULL)::int no_email_found,
      count(*) FILTER (WHERE created_at - last_out <= interval '2 minutes')::int within_2_min,
      count(*) FILTER (WHERE created_at - last_out > interval '2 minutes' AND created_at - last_out <= interval '1 hour')::int within_1_hour,
      count(*) FILTER (WHERE created_at - last_out > interval '1 hour')::int later
    FROM s GROUP BY reason ORDER BY reason`, [d])).rows;
  // One page in detail (23 Dec, /rfq/new had views but no requests): where the views came from. 'internal' = clicked from
  // another BuySense page; country from the CDN header. India views are likely the owner's or our own (not provable).
  const pageDetail = {
    path: one,
    bySource: (await db.query(`SELECT source, sum(views)::int views FROM page_views_daily WHERE path=$1 AND day >= current_date - $2::int GROUP BY 1 ORDER BY 2 DESC`, [one, d])).rows,
    byCountry: (await db.query(`SELECT coalesce(nullif(country_code,''),'unknown') country, sum(views)::int views FROM page_views_daily WHERE path=$1 AND day >= current_date - $2::int GROUP BY 1 ORDER BY 2 DESC`, [one, d])).rows,
    byDay: (await db.query(`SELECT day::text, sum(views)::int views FROM page_views_daily WHERE path=$1 AND day >= current_date - $2::int GROUP BY 1 ORDER BY 1`, [one, d])).rows,
  };
  const rfqForm = (await db.query(`SELECT step, sum(n)::int n FROM funnel_daily WHERE step LIKE 'rfq_%' AND day >= current_date - $1::int GROUP BY 1 ORDER BY 1`, [d])).rows;
  // 29 Dec: the same steps by the visitor's country (device time zone, daily totals only), to tell buyers' countries from ours.
  const rfqFormByCountry = (await db.query(`SELECT step, coalesce(nullif(country_code,''),'unknown') country, sum(n)::int n FROM funnel_daily WHERE step LIKE 'rfq_%' AND day >= current_date - $1::int GROUP BY 1, 2 ORDER BY 1, 3 DESC`, [d])).rows;
  // 24 Dec: real views (the page ran in a browser and a person scrolled, tapped or stayed 5 s) beside the raw server count.
  const raw = async (p: string) => Number((await db.query(`SELECT coalesce(sum(views),0)::int n FROM page_views_daily WHERE path=$1 AND day >= current_date - $2::int`, [p, d])).rows[0].n);
  const engaged = async (s: string) => Number((await db.query(`SELECT coalesce(sum(n),0)::int n FROM funnel_daily WHERE step=$1 AND day >= current_date - $2::int`, [s, d])).rows[0].n);
  const realViews = [
    { path: '/rfq/new', raw: await raw('/rfq/new'), engaged: await engaged('rfq_page_engaged') },
    { path: '/supplier', raw: await raw('/supplier'), engaged: await engaged('supplier_page_engaged') },
    { path: '/affiliates', raw: await raw('/affiliates'), engaged: await engaged('affiliate_page_engaged') },
  ];
  return { days: d, pages, requests, optOuts, pageDetail, rfqForm, rfqFormByCountry, realViews,
    note: 'Page views: cookie-free server counts, known bots removed; since 29 Dec browsers that signed in to Admin are left out. realViews.engaged counts only views where a person scrolled, tapped or stayed 5 s (since 24 Dec). Opt-outs within 2 minutes of our email are most likely link scanners.' };
}

/** 29 Dec 2026: withdraw queued outbox emails before A36 sends them. Only rows still queued change; returns the rows withdrawn. */
export async function withdrawOwnerOutbox(db: pg.Pool, ids: string[]): Promise<{ id: string; to: string }[]> {
  return (await db.query(`UPDATE owner_outbox SET status='withdrawn', error='withdrawn in Admin' WHERE id = ANY($1::uuid[]) AND status='queued' RETURNING id, to_email`, [ids]))
    .rows.map((r) => ({ id: r.id, to: r.to_email }));
}
