-- A38 referral reward (owner decision 15 Dec 2026). Discounts are capped by margin headroom in code.
ALTER TABLE orders ADD COLUMN IF NOT EXISTS discount numeric(14,2) NOT NULL DEFAULT 0 CHECK (discount >= 0);
ALTER TABLE orders ADD COLUMN IF NOT EXISTS referral_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS voucher_code text;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS referral_discount numeric(14,2) NOT NULL DEFAULT 0;
ALTER TABLE orders ADD COLUMN IF NOT EXISTS voucher_discount numeric(14,2) NOT NULL DEFAULT 0;
CREATE TABLE referral_codes (
  code text PRIMARY KEY,
  email citext NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_sent_at timestamptz
);
CREATE TABLE referral_rewards (
  order_id uuid PRIMARY KEY REFERENCES orders(id),
  code text NOT NULL REFERENCES referral_codes(code),
  referrer_email citext NOT NULL,
  status text NOT NULL DEFAULT 'waiting' CHECK (status IN ('waiting','issued','void')),
  voucher_code text,
  amount numeric(14,2),
  currency_code char(3),
  reason text,
  created_at timestamptz NOT NULL DEFAULT now(),
  decided_at timestamptz
);
CREATE TABLE vouchers (
  code text PRIMARY KEY,
  email citext NOT NULL,
  amount numeric(14,2) NOT NULL CHECK (amount >= 0),
  currency_code char(3) NOT NULL,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','used','expired','void')),
  source text NOT NULL,
  expires_at timestamptz NOT NULL,
  used_order_id uuid REFERENCES orders(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX vouchers_email ON vouchers (email) WHERE status = 'active';
INSERT INTO system_settings (key, value) VALUES
  ('referral_terms', '{"enabled":true,"friendPct":5,"friendMaxUsd":5,"referrerPct":5,"referrerMaxUsd":5,"holdDays":30,"voucherDays":180}')
ON CONFLICT (key) DO NOTHING;
ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral'));
