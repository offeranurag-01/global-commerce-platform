import { createHmac, timingSafeEqual } from 'node:crypto';

/** Unsubscribe token for supplier outreach emails: HMAC of the address, so the link works without storing tokens. */
export function outreachStopToken(env: Record<string, string | undefined>, email: string): string {
  const key = env.APP_ENCRYPTION_KEY ?? env.CRON_SECRET ?? 'buysense-outreach';
  return createHmac('sha256', key).update(`outreach-stop:${email.trim().toLowerCase()}`).digest('base64url').slice(0, 32);
}
export function outreachStopValid(env: Record<string, string | undefined>, email: string, token: string): boolean {
  const want = Buffer.from(outreachStopToken(env, email)); const got = Buffer.from(String(token));
  return want.length === got.length && timingSafeEqual(want, got);
}

export interface CampaignStat { campaign: string; prospects: number; sent: number; replies: number; stops: number; quickStops: number; rfqs: number }
/**
 * Per-campaign results of buyer outreach (daily tactics): prospects emailed, emails sent, replies, opt-outs/complaints, and
 * confirmed business RFQs from the same company domain after its first campaign email. Real rows only; synthetic RFQs excluded.
 */
export async function buyerCampaignStats(db: { query: (sql: string, args?: unknown[]) => Promise<{ rows: any[] }> }): Promise<CampaignStat[]> {
  return (await db.query(`
    WITH first AS (SELECT l.campaign, l.buyer_prospect_id pid, min(l.sent_at) first_at FROM outreach_log l
                    WHERE l.campaign IS NOT NULL AND l.direction='out' AND l.status='sent' AND l.buyer_prospect_id IS NOT NULL GROUP BY 1, 2)
    SELECT f.campaign,
      count(DISTINCT f.pid)::int prospects,
      (SELECT count(*) FROM outreach_log o WHERE o.campaign=f.campaign AND o.direction='out' AND o.status='sent')::int sent,
      count(DISTINCT f.pid) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_log i WHERE i.buyer_prospect_id=f.pid AND i.direction='in' AND i.created_at >= f.first_at))::int replies,
      count(DISTINCT f.pid) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email=p.contact_email AND x.reason IN ('opt_out','replied_stop','complaint')))::int stops,
      -- D22k: link opt-outs within 2 minutes of one of our emails: almost always a company's link scanner, not a person (23 Dec:
      -- 150 of 160). Counted apart so a campaign is judged on people; they stay suppressed either way.
      count(DISTINCT f.pid) FILTER (WHERE EXISTS (SELECT 1 FROM outreach_suppressions x WHERE x.email=p.contact_email AND x.reason='opt_out'
        AND EXISTS (SELECT 1 FROM outreach_log o WHERE o.buyer_prospect_id=f.pid AND o.direction='out' AND o.status='sent'
          AND o.sent_at <= x.created_at AND o.sent_at > x.created_at - interval '2 minutes')))::int "quickStops",
      count(DISTINCT r.id)::int rfqs
    FROM first f JOIN buyer_prospects p ON p.id=f.pid
    LEFT JOIN shopping_requests r ON r.kind='business' AND r.confirmed_at IS NOT NULL AND r.created_at >= f.first_at
      AND (lower(split_part(r.email::text, '@', 2)) = p.host OR lower(split_part(r.email::text, '@', 2)) LIKE '%.' || p.host)
    GROUP BY f.campaign ORDER BY f.campaign`)).rows as CampaignStat[];
}
