-- Owner direction 17 Dec 2026 17:34 UTC: every confirmed RFQ gets a first answer within 20 minutes: 2-3 candidate
-- suppliers with public prices or estimates (landed cost where possible), labelled "indicative, not yet verified".
-- Verified quotes follow through the supplier portal. One row per RFQ; minutes = confirmation to email.
CREATE TABLE rfq_first_answers (
  request_id uuid PRIMARY KEY REFERENCES shopping_requests(id) ON DELETE CASCADE,
  options jsonb NOT NULL DEFAULT '[]'::jsonb,
  option_count int NOT NULL DEFAULT 0,
  email_status text NOT NULL,
  minutes numeric(8,1),
  cost_usd numeric(10,4) NOT NULL DEFAULT 0,
  sent_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach','supplier_notice','rfq_quote','buyer_outreach','rfq_first_answer'));
