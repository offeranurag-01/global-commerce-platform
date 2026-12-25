-- 22 Dec 2026 (owner: 600 buyer / 200 supplier emails a day; only 18 + 23 went out). The mail layer stopped every email once
-- 300 had gone out in 24 hours (MAIL_DAILY_LIMIT default), below the 1,000/day of the Hostinger Business Starter mailbox and
-- the 800 outreach room the ramp allows. Each run then marked one prospect "failed" and stopped. Those prospects were never
-- emailed: give them their turn back.
DELETE FROM outreach_log l
 WHERE l.direction = 'out' AND l.status = 'failed'
   AND EXISTS (SELECT 1 FROM email_log e WHERE e.related_id = l.id::text AND e.status = 'skipped' AND e.error = 'daily send limit reached');
