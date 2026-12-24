-- BuySense's own affiliate programme (owner 24 Dec 2026): affiliates get a link to items we sell ourselves and half of our margin
-- (Petite Forest Studio items: 5% of the item price). Nothing here pays anyone: the owner approves and makes each payout.
CREATE TABLE affiliate_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE CHECK (code ~ '^[A-HJ-NP-Z2-9]{8}$'),
  stats_token text NOT NULL UNIQUE,
  name text NOT NULL,
  email citext NOT NULL UNIQUE,
  country_code char(2),
  channel text,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  status_note text,
  terms_version text NOT NULL,
  terms_accepted_at timestamptz NOT NULL DEFAULT now(),
  last_emailed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE affiliate_visits_daily (
  affiliate_id uuid NOT NULL REFERENCES affiliate_accounts(id) ON DELETE CASCADE,
  day date NOT NULL DEFAULT current_date,
  visits integer NOT NULL DEFAULT 0,
  PRIMARY KEY (affiliate_id, day)
);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS affiliate_code text;
CREATE TABLE affiliate_sales (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  affiliate_id uuid NOT NULL REFERENCES affiliate_accounts(id),
  source text NOT NULL CHECK (source IN ('order','whatsapp')),
  order_id uuid UNIQUE REFERENCES orders(id),
  reference text,                                  -- payment reference of a WhatsApp order
  item text NOT NULL,
  sale_amount numeric(14,2) NOT NULL CHECK (sale_amount >= 0),
  commission numeric(14,2) CHECK (commission >= 0), -- null = our cost is unknown, the owner sets it
  currency_code char(3) NOT NULL,
  received_at timestamptz NOT NULL,                -- when the customer's money reached us
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','due','paid','void')),
  note text,
  payout_reference text,
  paid_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK ((source = 'order') = (order_id IS NOT NULL)),
  CHECK (source <> 'whatsapp' OR reference IS NOT NULL),
  CHECK (status <> 'paid' OR (commission IS NOT NULL AND payout_reference IS NOT NULL AND paid_at IS NOT NULL))
);
CREATE UNIQUE INDEX affiliate_sales_whatsapp_ref ON affiliate_sales (lower(reference)) WHERE source = 'whatsapp';
CREATE INDEX affiliate_sales_affiliate ON affiliate_sales (affiliate_id);
CREATE INDEX affiliate_sales_open ON affiliate_sales (status, received_at) WHERE status IN ('waiting','due');
ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach','supplier_notice','rfq_quote','buyer_outreach','rfq_first_answer','owner_message','consultant_notice','owner_alert','affiliate_notice'));
