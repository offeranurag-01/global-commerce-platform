-- Sales and import consultant programme (owner 21 Dec 2026). A consultant sends clients' RFQs with their own code; when a deal
-- closes the consultant earns a share of BuySense's fee agreed in writing per deal (owner card: no fixed %). Payouts are
-- approved by the founder (no auto-pay). Consultants can also send a plain requirement without an RFQ (customer_enquiries).
CREATE TABLE consultant_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-Z0-9]{6,12}$'),
  name text NOT NULL,
  company text,
  email citext NOT NULL UNIQUE,
  country_code char(2),
  website text,
  speciality text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected','suspended')),
  status_note text,
  terms_version text NOT NULL,
  terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE shopping_requests ADD COLUMN consultant_id uuid REFERENCES consultant_accounts(id) ON DELETE SET NULL;
CREATE INDEX shopping_requests_consultant ON shopping_requests (consultant_id) WHERE consultant_id IS NOT NULL;
ALTER TABLE customer_enquiries ADD COLUMN consultant_id uuid REFERENCES consultant_accounts(id) ON DELETE SET NULL;
CREATE INDEX customer_enquiries_consultant ON customer_enquiries (consultant_id) WHERE consultant_id IS NOT NULL;
ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach','supplier_notice','rfq_quote','buyer_outreach','rfq_first_answer','owner_message','consultant_notice'));
