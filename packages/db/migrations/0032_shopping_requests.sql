-- Owner 17 Dec 2026: "AI purchasing agent" on the site. A shopper describes what they need and a budget; A40 watches the
-- real catalogue and emails matching products under that budget. It never buys anything: the shopper opens the product
-- and decides. Double opt-in like price alerts, one-click stop, ends after 30 days.
CREATE TABLE shopping_requests (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL,
  request_text text NOT NULL,
  terms text NOT NULL,
  max_price numeric(14,2) NOT NULL CHECK (max_price > 0),
  currency_code char(3) NOT NULL,
  country_code char(2),
  active boolean NOT NULL DEFAULT false,
  confirm_token text NOT NULL UNIQUE,
  stop_token text NOT NULL UNIQUE,
  confirmed_at timestamptz,
  last_notified_at timestamptz,
  sent_product_ids uuid[] NOT NULL DEFAULT '{}',
  emails_sent int NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL DEFAULT now() + interval '30 days',
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX shopping_requests_due ON shopping_requests (active, expires_at) WHERE active;
CREATE INDEX shopping_requests_email ON shopping_requests (email, created_at);

ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match'));

-- A40 now also works shopping requests, so it runs every hour instead of once a day.
UPDATE agent_definitions SET schedule = '20 * * * *', updated_at = now() WHERE code = 'A40';

-- A62 Product Finder (owner 17 Dec 2026): "if we don't have the product users search, one agent should search it and give it
-- to the product agent to add, and inform the customer". One row per wanted product (search with no results or an
-- unmatched shopping request); A62 looks for it at CJdropshipping (US warehouse) and adds hits to My Products for A06.
CREATE TABLE product_gaps (
  keyword text PRIMARY KEY,
  searches int NOT NULL DEFAULT 0,
  requests int NOT NULL DEFAULT 0,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','added','stocked','not_found')),
  attempts int NOT NULL DEFAULT 0,
  last_searched_at timestamptz,
  supplier_found int NOT NULL DEFAULT 0,
  supplier_added text[] NOT NULL DEFAULT '{}',
  last_error text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX product_gaps_open ON product_gaps (status, last_searched_at NULLS FIRST);
