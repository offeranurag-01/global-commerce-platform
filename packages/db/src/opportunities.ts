import type pg from 'pg';
import { sendMail } from './mail.js';

/** Daily purchasing opportunity newsletter (owner, 29 Dec 2026): what a subscriber agrees to, stored with the sign-up. */
export const OPPORTUNITY_CONSENT = 'Email me the BuySense purchasing opportunity newsletter, at most one email a day. I can stop at any time with one click.';

/** The issue date is the date in India, where the issue is written. */
export const opportunityDate = (now: Date) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Kolkata', year: 'numeric', month: '2-digit', day: '2-digit' }).format(now);

/** Sends today's issue, in small batches, to confirmed subscribers of this newsletter only. An older issue is never sent. */
export async function sendOpportunityIssue(db: pg.Pool, env: Record<string, string | undefined>, now: Date): Promise<{ sent: number; failed: number }> {
  const out = { sent: 0, failed: 0 };
  const date = opportunityDate(now);
  const issue = (await db.query(`SELECT subject, body FROM opportunity_issues WHERE issue_date=$1 AND withdrawn_at IS NULL`, [date])).rows[0];
  if (!issue) return out;
  const site = (env.SITE_URL ?? 'https://buysense.online').replace(/\/$/, '');
  const batch = Number(env.OPPORTUNITY_EMAIL_BATCH ?? 20);
  const to = (await db.query(`SELECT s.email, s.stop_token FROM opportunity_subscribers s WHERE s.status='opted_in'
      AND NOT EXISTS (SELECT 1 FROM opportunity_recipients r WHERE r.issue_date=$1 AND r.email=s.email) ORDER BY s.created_at LIMIT $2`, [date, batch])).rows;
  for (const r of to) {
    const claimed = await db.query(`INSERT INTO opportunity_recipients (issue_date, email) VALUES ($1,$2) ON CONFLICT DO NOTHING`, [date, r.email]);
    if (!claimed.rowCount) continue;
    const stop = `${site}/api/opportunities/stop?token=${r.stop_token}`;
    const res = await sendMail(db, env, { kind: 'marketing', to: r.email, subject: issue.subject, listUnsubscribe: stop,
      text: `${issue.body}\n\nTeam BuySense\n\n—\nYou get this because you signed up for the purchasing opportunity newsletter at ${site}/opportunities.\nStop with one click: ${stop}\nBuySense, C-6, First Floor, Lohia Path, near Ashoka Tubewells, Gomti Nagar, Lucknow 226010, India` });
    if (res.status === 'skipped') { // SMTP missing or the daily limit reached: free the place and try again next hour
      await db.query(`DELETE FROM opportunity_recipients WHERE issue_date=$1 AND email=$2`, [date, r.email]);
      break;
    }
    await db.query(`UPDATE opportunity_recipients SET status=$3 WHERE issue_date=$1 AND email=$2`, [date, r.email, res.status]);
    if (res.status === 'sent') out.sent++; else out.failed++;
  }
  return out;
}
