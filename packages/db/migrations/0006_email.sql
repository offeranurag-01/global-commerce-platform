-- Email (S18, S19): Hostinger SMTP. Every send is logged; alerts need double opt-in.
CREATE TABLE email_log (
  id bigserial PRIMARY KEY,
  kind text NOT NULL CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report')),
  to_email citext NOT NULL,
  subject text NOT NULL,
  status text NOT NULL CHECK (status IN ('sent','failed','skipped')),
  provider_message_id text,
  error text,
  related_id text,
  sent_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_log_time ON email_log (sent_at DESC);
ALTER TABLE price_alerts ADD COLUMN confirm_token text UNIQUE;
ALTER TABLE price_alerts ADD COLUMN confirmed_at timestamptz;
ALTER TABLE price_alerts ADD COLUMN stop_token text UNIQUE;
-- Alerts created before email existed were never confirmed: they stay inactive until the person re-subscribes.
UPDATE price_alerts SET active = false WHERE confirmed_at IS NULL;
