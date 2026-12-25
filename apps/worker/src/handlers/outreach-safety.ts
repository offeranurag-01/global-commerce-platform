/**
 * 25 Dec 2026 (coordinator, after the 24 Dec A37 reading: 24 of 84 runs failed, 17 cut by a restart or the 15-minute
 * cut-off, 7 by a database connection timeout). Two guards so an interrupted run can never send an email twice or leave
 * a sent email unrecorded:
 *
 * 1. reconcileOutreachDrafts: every email is first saved as a 'draft' row in outreach_log, then sent, then marked 'sent'.
 *    A run cut off between the send and the update left the row at 'draft'. The send itself is recorded in email_log
 *    (related_id = the outreach_log id), so at the start of each run old drafts are settled from email_log:
 *    sent -> 'sent' (with the real send time, and the prospect marked contacted), failed -> 'failed', skipped -> removed.
 *    A draft with no email_log row at all (cut off mid-send: unknown whether it went) stays a draft for good, and the
 *    follow-up queries treat a draft like a sent email at that step, so it is never sent a second time.
 *
 * 2. Send lease: after the 15-minute cut-off marks a slow run as failed, a retry can start while the first run is still
 *    sending. Only the holder of the lease sends; the lease lasts a few minutes and is renewed after every email.
 */
import type { AgentContext } from '../context.js';

type Stream = 'buyer' | 'supplier';
const STALE_MINUTES = 10;
const LEASE_SECONDS = 300;

export async function reconcileOutreachDrafts(ctx: AgentContext, stream: Stream): Promise<{ sent: number; failed: number; removed: number; unknown: number }> {
  const own = stream === 'buyer' ? 'l.buyer_prospect_id IS NOT NULL' : 'l.buyer_prospect_id IS NULL AND l.prospect_id IS NOT NULL';
  const old = `l.direction='out' AND l.status='draft' AND l.created_by='A37' AND ${own} AND l.created_at < now() - make_interval(mins => ${STALE_MINUTES})`;
  const sent = await ctx.db.query(`UPDATE outreach_log l SET status='sent', sent_at=e.sent_at
      FROM (SELECT DISTINCT ON (related_id) related_id, sent_at FROM email_log WHERE status='sent' AND related_id IS NOT NULL ORDER BY related_id, sent_at) e
     WHERE ${old} AND e.related_id = l.id::text RETURNING l.buyer_prospect_id, l.prospect_id`);
  for (const r of sent.rows) {
    if (stream === 'buyer') await ctx.db.query(`UPDATE buyer_prospects SET status='contacted', last_contacted_at=greatest(coalesce(last_contacted_at, '-infinity'), now()), updated_at=now() WHERE id=$1 AND status IN ('prospect','contacted')`, [r.buyer_prospect_id]);
    else await ctx.db.query(`UPDATE partner_prospects SET status='contacted', last_contacted_at=now(), updated_at=now() WHERE id=$1 AND status IN ('prospect','contacted')`, [r.prospect_id]);
  }
  const failed = await ctx.db.query(`UPDATE outreach_log l SET status='failed' WHERE ${old}
      AND EXISTS (SELECT 1 FROM email_log e WHERE e.related_id = l.id::text AND e.status='failed')
      AND NOT EXISTS (SELECT 1 FROM email_log e WHERE e.related_id = l.id::text AND e.status='sent')`);
  const removed = await ctx.db.query(`DELETE FROM outreach_log l WHERE ${old}
      AND EXISTS (SELECT 1 FROM email_log e WHERE e.related_id = l.id::text AND e.status='skipped')
      AND NOT EXISTS (SELECT 1 FROM email_log e WHERE e.related_id = l.id::text AND e.status IN ('sent','failed'))`);
  const unknown = Number((await ctx.db.query(`SELECT count(*)::int n FROM outreach_log l WHERE ${old} AND l.created_at > now() - interval '7 days'`)).rows[0].n);
  const out = { sent: sent.rowCount ?? 0, failed: failed.rowCount ?? 0, removed: removed.rowCount ?? 0, unknown };
  if (out.sent || out.failed || out.removed) await ctx.log('warn', `${stream} outreach: settled emails left unrecorded by an interrupted run`, out);
  return out;
}

const leaseKey = (stream: Stream) => `a37_send_lease_${stream}`;

/** True when this run may send. Another run holding a live lease means it is still sending: this one sends nothing. */
export async function takeSendLease(ctx: AgentContext, stream: Stream): Promise<boolean> {
  const r = await ctx.db.query(`INSERT INTO system_settings (key, value) VALUES ($1, jsonb_build_object('holder', $2::text, 'until', now() + make_interval(secs => $3)))
      ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now()
      WHERE (system_settings.value->>'until')::timestamptz < now() OR system_settings.value->>'holder' = $2 RETURNING key`, [leaseKey(stream), ctx.runId, LEASE_SECONDS]);
  return (r.rowCount ?? 0) > 0;
}

/** Renews the lease after each email; false when another run has taken it over (then stop sending). */
export async function renewSendLease(ctx: AgentContext, stream: Stream): Promise<boolean> {
  const r = await ctx.db.query(`UPDATE system_settings SET value = jsonb_build_object('holder', $2::text, 'until', now() + make_interval(secs => $3)), updated_at = now()
      WHERE key=$1 AND value->>'holder' = $2`, [leaseKey(stream), ctx.runId, LEASE_SECONDS]);
  return (r.rowCount ?? 0) > 0;
}

export async function releaseSendLease(ctx: AgentContext, stream: Stream): Promise<void> {
  await ctx.db.query(`UPDATE system_settings SET value = jsonb_set(value, '{until}', to_jsonb(now() - interval '1 second')), updated_at = now()
      WHERE key=$1 AND value->>'holder' = $2`, [leaseKey(stream), ctx.runId]).catch(() => undefined);
}
