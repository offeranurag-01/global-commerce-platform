import type pg from 'pg';
import { sendMail } from './mail.js';

/**
 * Owner 19 Dec 2026 ("All emails should go with info@buysense"): sends one-to-one emails the owner asked for, queued in
 * owner_outbox by the "Send email from info@" workflow, through the site mailer (info@buysense.online). A few per run;
 * the mailer's daily limit still applies. Opted-out addresses are never emailed.
 */
export async function sendOwnerOutbox(db: pg.Pool, env: Record<string, string | undefined>, limit = 20): Promise<{ sent: number; failed: number }> {
  const rows = (await db.query(`UPDATE owner_outbox SET status='failed', error='sending' WHERE id IN (
      SELECT id FROM owner_outbox WHERE status='queued' ORDER BY created_at LIMIT $1 FOR UPDATE SKIP LOCKED) RETURNING id, to_email, cc, subject, body`, [limit])).rows;
  let sent = 0, failed = 0;
  for (const r of rows) {
    const all = [r.to_email, ...(r.cc as string[])].map((e: string) => e.toLowerCase());
    const blocked = (await db.query(`SELECT email FROM outreach_suppressions WHERE email = ANY($1::text[])`, [all])).rows.map((x) => x.email);
    if (blocked.includes(String(r.to_email).toLowerCase())) { await db.query(`UPDATE owner_outbox SET error='recipient opted out' WHERE id=$1`, [r.id]); failed++; continue; }
    const res = await sendMail(db, env, { kind: 'owner_message', to: r.to_email, cc: (r.cc as string[]).filter((e) => !blocked.includes(e.toLowerCase())), subject: r.subject, text: r.body, relatedId: r.id });
    if (res.status === 'sent') { await db.query(`UPDATE owner_outbox SET status='sent', error=NULL, sent_at=now() WHERE id=$1`, [r.id]); sent++; }
    else if (res.status === 'skipped' && /daily send limit/.test(res.error)) await db.query(`UPDATE owner_outbox SET status='queued', error=NULL WHERE id=$1`, [r.id]); // try next run
    else { await db.query(`UPDATE owner_outbox SET error=$2 WHERE id=$1`, [r.id, res.error.slice(0, 300)]); failed++; }
  }
  return { sent, failed };
}
