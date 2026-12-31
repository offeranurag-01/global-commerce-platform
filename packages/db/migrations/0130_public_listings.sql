-- Owner 31 Dec 2026 (attraction mission): a buyer may agree to show a request in public, and verified suppliers may announce
-- surplus stock, free capacity or a search for distributors. Both show only after a person at BuySense has approved the text,
-- and never with a name or contact: private deals go through BuySense.
CREATE TABLE IF NOT EXISTS request_shares (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL UNIQUE REFERENCES shopping_requests(id) ON DELETE CASCADE,
  title text NOT NULL CHECK (length(title) BETWEEN 5 AND 140),
  details text CHECK (length(details) <= 1000),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','shown','rejected','off')),
  consent_at timestamptz NOT NULL DEFAULT now(),
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE IF NOT EXISTS supplier_offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES supplier_accounts(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('surplus','capacity','distributor')),
  title text NOT NULL CHECK (length(title) BETWEEN 5 AND 140),
  details text NOT NULL CHECK (length(details) BETWEEN 20 AND 1000),
  quantity text CHECK (length(quantity) <= 80),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','shown','rejected','off')),
  expires_at timestamptz NOT NULL,
  decided_by uuid REFERENCES users(id) ON DELETE SET NULL,
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS supplier_offers_live ON supplier_offers (status, expires_at);
-- Tender alerts by email: off until the supplier ticks the box in its portal. The time also marks what is new.
ALTER TABLE supplier_accounts ADD COLUMN IF NOT EXISTS tender_alerts boolean NOT NULL DEFAULT false;
ALTER TABLE supplier_accounts ADD COLUMN IF NOT EXISTS last_tender_alert_at timestamptz;
