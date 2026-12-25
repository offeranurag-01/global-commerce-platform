-- 25 Dec 2026: A37 settles emails left at 'draft' by an interrupted run from email_log.related_id (outreach_log id).
CREATE INDEX IF NOT EXISTS email_log_related ON email_log (related_id) WHERE related_id IS NOT NULL;
