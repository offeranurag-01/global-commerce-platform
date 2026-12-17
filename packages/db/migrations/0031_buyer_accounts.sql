-- Buyer accounts (S18 customer accounts; owner request 17 Dec 2026): sign-up with a profile, email + password login with an
-- emailed one-time code, forgot password, and a buyer dashboard. Buyers live in `users` with is_admin=false.
ALTER TABLE users ADD COLUMN IF NOT EXISTS phone text;
ALTER TABLE users ADD COLUMN IF NOT EXISTS email_verified_at timestamptz;
ALTER TABLE users ADD COLUMN IF NOT EXISTS updated_at timestamptz;

-- Buyer sessions use their own cookie and kind, so a shopper session can never act as an admin session.
ALTER TABLE sessions ADD COLUMN IF NOT EXISTS kind text NOT NULL DEFAULT 'admin' CHECK (kind IN ('admin','buyer'));

-- One-time email codes. Only an HMAC of the code is stored; a sign-up's details (incl. the password hash) wait in `payload`
-- until the code is entered, so unverified addresses never become accounts.
CREATE TABLE email_otps (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  purpose text NOT NULL CHECK (purpose IN ('signup','login','reset')),
  email citext NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  code_hash text,                      -- NULL = no code was sent (unknown email); verification always fails
  payload text,                        -- encrypted JSON (sign-up details)
  attempts integer NOT NULL DEFAULT 0,
  sends integer NOT NULL DEFAULT 1,
  last_sent_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  used_at timestamptz,
  ip_hash text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX email_otps_email_recent ON email_otps (email, created_at DESC);

-- Saved delivery addresses; the address itself is encrypted at rest like orders.shipping_address_enc.
CREATE TABLE buyer_addresses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  label text NOT NULL DEFAULT 'Home',
  address_enc text NOT NULL,
  is_default boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX buyer_addresses_user ON buyer_addresses (user_id);
CREATE INDEX orders_email_lower ON orders (lower(email::text));

ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match'));
