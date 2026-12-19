-- Owner 19 Dec 2026: "All emails should go with info@buysense". One-to-one emails the owner asks for (e.g. a supplier invite to a
-- named founder, with cc) are queued here by the "Send email from info@" workflow and sent by the site mailer (A36, hourly).
CREATE TABLE IF NOT EXISTS owner_outbox (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  to_email     text NOT NULL CHECK (to_email ~ '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  cc           text[] NOT NULL DEFAULT '{}' CHECK (cardinality(cc) <= 5),
  subject      text NOT NULL CHECK (length(subject) BETWEEN 3 AND 200),
  body         text NOT NULL CHECK (length(body) BETWEEN 20 AND 8000),
  requested_by text NOT NULL,
  status       text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
  error        text,
  sent_at      timestamptz,
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS owner_outbox_queued_idx ON owner_outbox (created_at) WHERE status = 'queued';
ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach','supplier_notice','rfq_quote','buyer_outreach','rfq_first_answer','owner_message'));
