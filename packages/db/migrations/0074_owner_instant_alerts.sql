-- Owner 22 Dec 2026 (card "Build instant alerts only"): one email to the owner, within minutes, for each real buyer or
-- supplier reply, new business RFQ and new find-it request, with the message and a draft answer (never auto-sent).
-- A18 reads the mailbox every 10 minutes instead of every 3 hours (the schedule is set only on insert, so it is changed here).
UPDATE agent_definitions SET schedule = '*/10 * * * *', updated_at = now() WHERE code = 'A18';

ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach','supplier_notice','rfq_quote','buyer_outreach','rfq_first_answer','owner_message','consultant_notice','owner_alert'));

CREATE INDEX IF NOT EXISTS email_log_related ON email_log (kind, related_id);
