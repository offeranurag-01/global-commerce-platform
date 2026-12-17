-- Supplier portal, Phase B of the owner's procurement mandate (17 Dec 2026; D16).
-- A supplier signs in with a normal BuySense account (email code login), registers a company, and waits for the owner to
-- verify it. Only verified suppliers see open business RFQs and can quote on them. A supplier is never shown to shoppers as
-- a partner; its catalogue is stored for review and is not published to the shop by this migration.
CREATE TABLE supplier_accounts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL UNIQUE REFERENCES users(id) ON DELETE CASCADE,
  company text NOT NULL,
  website text,
  country_code char(2) NOT NULL,
  contact_name text NOT NULL,
  phone text,
  kind text NOT NULL DEFAULT 'other' CHECK (kind IN ('manufacturer','distributor','wholesaler','dropship','print_on_demand','digital','software','other')),
  categories text[] NOT NULL DEFAULT '{}',
  ships_to text[] NOT NULL DEFAULT '{}',
  description text,
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','verified','rejected','suspended')),
  status_note text,
  decided_by uuid REFERENCES users(id),
  decided_at timestamptz,
  prospect_id uuid REFERENCES partner_prospects(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX supplier_accounts_status ON supplier_accounts (status, created_at);

-- Catalogue rows uploaded by the supplier (CSV). Replaced per SKU on re-upload.
CREATE TABLE supplier_catalog_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_id uuid NOT NULL REFERENCES supplier_accounts(id) ON DELETE CASCADE,
  sku text NOT NULL,
  title text NOT NULL,
  category text,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price > 0),
  currency_code char(3) NOT NULL,
  moq integer NOT NULL DEFAULT 1 CHECK (moq >= 1),
  lead_days integer CHECK (lead_days >= 0),
  stock integer CHECK (stock >= 0),
  ships_from char(2),
  url text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (supplier_id, sku)
);

-- Quotes from verified suppliers on business RFQs (shopping_requests kind='business'). One live quote per supplier per RFQ.
CREATE TABLE rfq_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES shopping_requests(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES supplier_accounts(id) ON DELETE CASCADE,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price > 0),
  quantity integer NOT NULL CHECK (quantity >= 1),
  currency_code char(3) NOT NULL,
  shipping numeric(14,2) NOT NULL DEFAULT 0 CHECK (shipping >= 0),
  tax numeric(14,2) NOT NULL DEFAULT 0 CHECK (tax >= 0),
  fees numeric(14,2) NOT NULL DEFAULT 0 CHECK (fees >= 0),
  lead_days integer NOT NULL CHECK (lead_days >= 0),
  valid_until date NOT NULL,
  notes text,
  status text NOT NULL DEFAULT 'submitted' CHECK (status IN ('submitted','withdrawn','accepted','declined','expired')),
  decided_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (request_id, supplier_id)
);
CREATE INDEX rfq_quotes_request ON rfq_quotes (request_id, status);

ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach','supplier_notice','rfq_quote'));
