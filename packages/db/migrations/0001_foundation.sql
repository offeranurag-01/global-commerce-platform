-- 0001_foundation.sql — core schema (spec S26). Applied in a transaction by src/migrate.ts.
CREATE EXTENSION IF NOT EXISTS pgcrypto;
CREATE EXTENSION IF NOT EXISTS pg_trgm;
CREATE EXTENSION IF NOT EXISTS citext;
CREATE EXTENSION IF NOT EXISTS vector;

-- ───────────── Identity, roles, permissions (S27) ─────────────
CREATE TABLE roles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  description text
);
CREATE TABLE permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  code text NOT NULL UNIQUE,
  description text
);
CREATE TABLE role_permissions (
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  permission_id uuid NOT NULL REFERENCES permissions(id) ON DELETE CASCADE,
  PRIMARY KEY (role_id, permission_id)
);
CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext UNIQUE,
  password_hash text,
  display_name text,
  is_admin boolean NOT NULL DEFAULT false,
  mfa_secret_enc text,              -- encrypted TOTP secret (admins must enrol)
  mfa_enabled boolean NOT NULL DEFAULT false,
  country_code char(2),
  currency_code char(3),
  language_code text,
  referral_code text UNIQUE,
  referred_by uuid REFERENCES users(id),
  membership_tier text NOT NULL DEFAULT 'free',
  created_at timestamptz NOT NULL DEFAULT now(),
  deleted_at timestamptz            -- data deletion workflow (S27)
);
CREATE TABLE user_roles (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  role_id uuid NOT NULL REFERENCES roles(id) ON DELETE CASCADE,
  PRIMARY KEY (user_id, role_id)
);
CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  token_hash text NOT NULL UNIQUE,
  mfa_verified boolean NOT NULL DEFAULT false,
  ip inet,
  user_agent text,
  created_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL,
  revoked_at timestamptz
);

-- ───────────── Geography & money (S14, S23) ─────────────
CREATE TABLE currencies (
  code char(3) PRIMARY KEY,
  minor_units smallint NOT NULL DEFAULT 2,
  symbol text
);
CREATE TABLE countries (
  code char(2) PRIMARY KEY,
  name text NOT NULL,
  currency_code char(3) NOT NULL REFERENCES currencies(code),
  languages text[] NOT NULL DEFAULT '{}',
  is_active boolean NOT NULL DEFAULT true,
  affiliate_enabled boolean NOT NULL DEFAULT true,
  direct_sales_enabled boolean NOT NULL DEFAULT false,   -- S14.5 gate
  direct_sales_requirements jsonb NOT NULL DEFAULT '{}'::jsonb,
  shipping_restrictions jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE languages (
  code text PRIMARY KEY,
  name text NOT NULL,
  is_active boolean NOT NULL DEFAULT true
);
CREATE TABLE exchange_rates (
  id bigserial PRIMARY KEY,
  base char(3) NOT NULL REFERENCES currencies(code),
  quote char(3) NOT NULL REFERENCES currencies(code),
  rate numeric(20,10) NOT NULL CHECK (rate > 0),
  source text NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (base, quote, fetched_at)
);
CREATE INDEX exchange_rates_latest ON exchange_rates (base, quote, fetched_at DESC);
CREATE TABLE tax_rules (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  country_code char(2) NOT NULL REFERENCES countries(code),
  category_id uuid,
  kind text NOT NULL,            -- vat | gst | duty | sales_tax
  rate numeric(8,6) NOT NULL,
  notes text,
  source_url text,
  verified_at timestamptz
);

-- ───────────── Catalogue (S4, S5, S26) ─────────────
CREATE TABLE categories (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  parent_id uuid REFERENCES categories(id) ON DELETE RESTRICT,
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  scoring_profile text NOT NULL DEFAULT 'physical' CHECK (scoring_profile IN ('physical','affiliate','software','digital')),
  margin_key text,
  target_count integer,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('proposed','active','hidden','excluded')),
  exclusion_reason text,
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);
ALTER TABLE tax_rules ADD CONSTRAINT tax_rules_category_fk FOREIGN KEY (category_id) REFERENCES categories(id);
CREATE INDEX categories_parent ON categories (parent_id);

CREATE TABLE brands (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  normalised_name text NOT NULL UNIQUE
);

CREATE TABLE merchants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  website text,
  kind text NOT NULL DEFAULT 'retailer',
  rating numeric(3,2),
  verified boolean NOT NULL DEFAULT false,
  verified_at timestamptz,
  country_codes char(2)[] NOT NULL DEFAULT '{}',
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE suppliers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  website text,
  status text NOT NULL DEFAULT 'research_candidate'
    CHECK (status IN ('research_candidate','verifying','verified','active','backup','suspended','rejected')),
  ships_from char(2)[] NOT NULL DEFAULT '{}',
  ships_to char(2)[] NOT NULL DEFAULT '{}',
  api_available boolean,
  score numeric(5,2),
  score_breakdown jsonb NOT NULL DEFAULT '{}'::jsonb,
  return_policy text,
  refund_policy text,
  ordering_verified boolean NOT NULL DEFAULT false,
  source_url text,
  verified_at timestamptz,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE products (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  canonical_key text UNIQUE,            -- gtin:/mpn: key from dedupe (AC4, AC10)
  slug text NOT NULL UNIQUE,
  title text NOT NULL,
  brand_id uuid REFERENCES brands(id),
  category_id uuid REFERENCES categories(id),
  product_type text NOT NULL CHECK (product_type IN ('physical','digital','software','service','course','travel')),
  description text,
  benefits text[],
  limitations text[],
  gtin text,
  mpn text,
  status text NOT NULL DEFAULT 'research'
    CHECK (status IN ('research','pending','needs_review','active','out_of_stock','suspended','removed')),
  opportunity_score numeric(5,2),
  score_breakdown jsonb,
  compliance jsonb NOT NULL DEFAULT '{}'::jsonb,   -- {legal,licence,safety,distributionRights}
  indexable boolean NOT NULL DEFAULT false,          -- S16.5
  merged_into uuid REFERENCES products(id),
  is_synthetic boolean NOT NULL DEFAULT false,       -- HR.8
  embedding vector(384),
  search_tsv tsvector GENERATED ALWAYS AS (
    setweight(to_tsvector('simple', coalesce(title,'')), 'A') ||
    setweight(to_tsvector('simple', coalesce(description,'')), 'C')
  ) STORED,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  published_at timestamptz
);
CREATE INDEX products_search ON products USING gin (search_tsv);
CREATE INDEX products_title_trgm ON products USING gin (title gin_trgm_ops);
CREATE INDEX products_category_status ON products (category_id, status);
CREATE INDEX products_status ON products (status) WHERE merged_into IS NULL;

CREATE TABLE product_variants (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  sku text,
  attributes jsonb NOT NULL DEFAULT '{}'::jsonb,
  gtin text,
  UNIQUE (product_id, sku)
);
CREATE TABLE product_specs (
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  key text NOT NULL,
  value text NOT NULL,
  unit text,
  source text,
  PRIMARY KEY (product_id, key)
);
CREATE TABLE product_images (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  url text NOT NULL,
  alt_text text,
  usage_rights text NOT NULL,       -- must be authorised (S11.5)
  sort_order integer NOT NULL DEFAULT 0
);

-- ───────────── Partnerships (S6) ─────────────
CREATE TABLE affiliate_programmes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE,
  kind text NOT NULL CHECK (kind IN ('network','software','digital','travel','direct')),
  programme_url text,
  merchant_id uuid REFERENCES merchants(id),
  status text NOT NULL DEFAULT 'research_candidate' CHECK (status IN (
    'research_candidate','verifying','eligible','ineligible','ready_to_apply','awaiting_owner',
    'applied','pending','approved','rejected','integrated','suspended')),
  -- the 20-step registration workflow (S6.7) is stored as a checklist
  checks jsonb NOT NULL DEFAULT '{}'::jsonb,
  india_eligible boolean,
  automated_application_allowed boolean,
  promo_methods text[],
  api_available boolean,
  feed_available boolean,
  commission_desc text,
  commission_rate numeric(8,5),
  commission_flat numeric(12,2),
  commission_duration text,
  attribution_window_days integer,
  payout_methods text[],
  payout_threshold numeric(12,2),
  payout_currency char(3),
  settlement_cycle text,
  tax_docs text,
  countries char(2)[] NOT NULL DEFAULT '{}',
  categories text[] NOT NULL DEFAULT '{}',
  source_url text,                   -- official source used for verification
  verified_at timestamptz,
  next_action text,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE programme_applications (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_id uuid NOT NULL REFERENCES affiliate_programmes(id) ON DELETE CASCADE,
  country_code char(2) REFERENCES countries(code),
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','awaiting_owner','submitted','pending','approved','rejected','withdrawn')),
  applied_at timestamptz,
  decided_at timestamptz,
  rejection_reason text,
  traffic_channels text[],
  owner_action_id uuid,
  notes text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE affiliate_link_templates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_id uuid NOT NULL REFERENCES affiliate_programmes(id) ON DELETE CASCADE,
  country_code char(2) REFERENCES countries(code),
  template text NOT NULL,
  append_params jsonb NOT NULL DEFAULT '{}'::jsonb,
  allowed_hosts text[] NOT NULL,
  publisher_id_ref text,            -- reference to secret, never the secret itself
  sub_id_param text,
  UNIQUE (programme_id, country_code)
);

-- ───────────── Offers, prices, inventory (S3, S10) ─────────────
CREATE TABLE offers (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  variant_id uuid REFERENCES product_variants(id),
  model text NOT NULL CHECK (model IN ('affiliate','dropship','digital','software_affiliate','print_on_demand','lead_gen')),
  merchant_id uuid REFERENCES merchants(id),
  supplier_id uuid REFERENCES suppliers(id),
  programme_id uuid REFERENCES affiliate_programmes(id),
  country_code char(2) NOT NULL REFERENCES countries(code),
  currency_code char(3) NOT NULL REFERENCES currencies(code),
  price numeric(14,2) NOT NULL CHECK (price >= 0),
  list_price numeric(14,2),
  shipping_price numeric(14,2),
  delivery_info text,
  availability text NOT NULL DEFAULT 'unknown' CHECK (availability IN ('in_stock','out_of_stock','preorder','unknown','discontinued')),
  destination_url text,              -- affiliate: merchant page
  tracked_url text,                  -- affiliate: generated link
  commission_rate numeric(8,5),
  commission_flat numeric(12,2),
  cost_breakdown jsonb,              -- dropship: fixed & variable costs (S10.2)
  min_price numeric(14,2),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','active','stale','disabled','suspended')),
  -- provenance (S26.3)
  source_merchant text NOT NULL,
  source_product_id text NOT NULL,
  source_url text,
  imported_at timestamptz NOT NULL DEFAULT now(),
  last_verified_at timestamptz,
  price_observed_at timestamptz NOT NULL DEFAULT now(),
  freshness_ttl interval NOT NULL DEFAULT interval '24 hours',
  location_eligibility char(2)[] NOT NULL DEFAULT '{}',
  commercial_rights text,
  attribution text,
  permitted_usage text,
  import_batch_id uuid,
  is_synthetic boolean NOT NULL DEFAULT false,
  UNIQUE (source_merchant, source_product_id, country_code)   -- re-import updates, never duplicates (AC10)
);
CREATE INDEX offers_product ON offers (product_id, status);
CREATE INDEX offers_country_model ON offers (country_code, model, status);

CREATE TABLE price_history (
  id bigserial PRIMARY KEY,
  offer_id uuid NOT NULL REFERENCES offers(id) ON DELETE CASCADE,
  price numeric(14,2) NOT NULL,
  currency_code char(3) NOT NULL,
  observed_at timestamptz NOT NULL DEFAULT now(),
  source text NOT NULL
);
CREATE INDEX price_history_offer ON price_history (offer_id, observed_at DESC);

CREATE TABLE inventory (
  offer_id uuid PRIMARY KEY REFERENCES offers(id) ON DELETE CASCADE,
  quantity integer,
  source text,
  checked_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE import_batches (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source text NOT NULL,
  source_kind text NOT NULL CHECK (source_kind IN ('api','feed_csv','feed_xml','feed_json','sitemap','manual','synthetic')),
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  status text NOT NULL DEFAULT 'running',
  rows_seen integer NOT NULL DEFAULT 0,
  rows_created integer NOT NULL DEFAULT 0,
  rows_updated integer NOT NULL DEFAULT 0,
  rows_rejected integer NOT NULL DEFAULT 0,
  errors jsonb NOT NULL DEFAULT '[]'::jsonb
);
ALTER TABLE offers ADD CONSTRAINT offers_batch_fk FOREIGN KEY (import_batch_id) REFERENCES import_batches(id);

CREATE TABLE duplicate_candidates (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_a uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  product_b uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  similarity numeric(5,4) NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','merged','not_duplicate')),
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (product_a, product_b)
);

-- ───────────── Orders & payments (S15) ─────────────
CREATE TABLE orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id),
  email citext NOT NULL,
  country_code char(2) NOT NULL REFERENCES countries(code),
  currency_code char(3) NOT NULL REFERENCES currencies(code),
  subtotal numeric(14,2) NOT NULL,
  shipping numeric(14,2) NOT NULL DEFAULT 0,
  tax numeric(14,2) NOT NULL DEFAULT 0,
  total numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'created' CHECK (status IN (
    'created','payment_pending','paid','fulfilment_pending','forwarded','shipped','delivered',
    'cancelled','refund_pending','refunded','partially_refunded','disputed')),
  idempotency_key text NOT NULL UNIQUE,        -- duplicate order protection (S27)
  paypal_order_id text UNIQUE,
  paid_at timestamptz,                          -- set ONLY from verified capture/webhook (S15.10)
  shipping_address_enc text,
  is_synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE order_items (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id) ON DELETE CASCADE,
  offer_id uuid NOT NULL REFERENCES offers(id),
  quantity integer NOT NULL CHECK (quantity > 0),
  unit_price numeric(14,2) NOT NULL,
  unit_cost numeric(14,2)
);
CREATE TABLE payment_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider text NOT NULL DEFAULT 'paypal',
  provider_event_id text NOT NULL,
  event_type text NOT NULL,
  order_id uuid REFERENCES orders(id),
  amount numeric(14,2),
  currency_code char(3),
  signature_verified boolean NOT NULL,
  payload jsonb NOT NULL,
  received_at timestamptz NOT NULL DEFAULT now(),
  processed_at timestamptz,
  UNIQUE (provider, provider_event_id)        -- webhook replay protection
);
CREATE TABLE supplier_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  supplier_id uuid NOT NULL REFERENCES suppliers(id),
  idempotency_key text NOT NULL UNIQUE,        -- duplicate supplier payment protection (S27)
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','awaiting_owner','placed','paid','shipped','delivered','failed','cancelled')),
  supplier_reference text,
  cost numeric(14,2),
  currency_code char(3),
  placed_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE shipment_tracking (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  supplier_order_id uuid NOT NULL REFERENCES supplier_orders(id) ON DELETE CASCADE,
  carrier text,
  tracking_number text,
  status text,
  events jsonb NOT NULL DEFAULT '[]'::jsonb,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE refunds (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  amount numeric(14,2) NOT NULL CHECK (amount > 0),
  currency_code char(3) NOT NULL,
  reason text,
  status text NOT NULL DEFAULT 'requested' CHECK (status IN ('requested','awaiting_owner','approved','processed','rejected')),
  provider_refund_id text UNIQUE,
  requested_by text NOT NULL,
  approved_by uuid REFERENCES users(id),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE returns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_id uuid NOT NULL REFERENCES orders(id),
  order_item_id uuid REFERENCES order_items(id),
  reason text,
  status text NOT NULL DEFAULT 'requested',
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ───────────── Digital delivery (S3.C, AC25) ─────────────
CREATE TABLE digital_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  product_id uuid NOT NULL REFERENCES products(id),
  storage_key text NOT NULL,          -- private bucket key, never public URL
  licence_type text NOT NULL,
  licence_proof text NOT NULL,         -- evidence of distribution rights (S4.4)
  checksum_sha256 text NOT NULL
);
CREATE TABLE digital_licences (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES order_items(id),
  licence_key_enc text,
  issued_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE download_permissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_item_id uuid NOT NULL REFERENCES order_items(id),
  asset_id uuid NOT NULL REFERENCES digital_assets(id),
  token_hash text NOT NULL UNIQUE,
  max_downloads integer NOT NULL DEFAULT 5,
  downloads integer NOT NULL DEFAULT 0,
  expires_at timestamptz NOT NULL
);

-- ───────────── Commissions & finance (S23) ─────────────
CREATE TABLE affiliate_clicks (
  id bigserial PRIMARY KEY,
  offer_id uuid NOT NULL REFERENCES offers(id),
  sub_id text NOT NULL UNIQUE,
  session_id text,
  country_code char(2),
  referrer text,
  clicked_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX affiliate_clicks_time ON affiliate_clicks (clicked_at);
CREATE TABLE commissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_id uuid NOT NULL REFERENCES affiliate_programmes(id),
  network_transaction_id text NOT NULL,
  sub_id text,
  status text NOT NULL CHECK (status IN ('pending','approved','reversed','paid')),
  amount numeric(14,2) NOT NULL,
  currency_code char(3) NOT NULL,
  sale_amount numeric(14,2),          -- merchant GMV: informational only, NEVER our revenue (S23.2)
  event_at timestamptz NOT NULL,
  status_changed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (programme_id, network_transaction_id)
);
CREATE TABLE payouts_received (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  programme_id uuid REFERENCES affiliate_programmes(id),
  amount numeric(14,2) NOT NULL,
  currency_code char(3) NOT NULL,
  received_at date NOT NULL,
  method text,
  reference text,
  verified boolean NOT NULL DEFAULT false
);
CREATE TABLE business_expenses (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  category text NOT NULL CHECK (category IN ('supplier','shipping','payment_gateway','fx','refund','chargeback','marketing','hosting','api','ai','software','operating','tax_provision','other')),
  amount numeric(14,2) NOT NULL,
  currency_code char(3) NOT NULL,
  incurred_on date NOT NULL,
  description text,
  source text NOT NULL DEFAULT 'manual',
  is_synthetic boolean NOT NULL DEFAULT false
);
CREATE TABLE financial_reports (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  period text NOT NULL CHECK (period IN ('daily','weekly','monthly')),
  period_start date NOT NULL,
  report jsonb NOT NULL,
  generated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (period, period_start)
);
CREATE TABLE budgets (
  key text PRIMARY KEY,                -- e.g. monthly_tech_inr, implementation_inr, paid_ads_usd, ai_daily_usd
  amount numeric(14,2) NOT NULL,
  currency_code char(3) NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES users(id)
);
CREATE TABLE business_targets (
  key text PRIMARY KEY,
  value numeric NOT NULL,
  unit text NOT NULL,
  note text
);

-- ───────────── Customer retention (S18) ─────────────
CREATE TABLE wishlists (
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  added_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, product_id)
);
CREATE TABLE saved_comparisons (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  product_ids uuid[] NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE price_alerts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  email citext,
  product_id uuid NOT NULL REFERENCES products(id) ON DELETE CASCADE,
  kind text NOT NULL CHECK (kind IN ('price_drop','back_in_stock','new_offer')),
  target_price numeric(14,2),
  currency_code char(3),
  country_code char(2),
  active boolean NOT NULL DEFAULT true,
  last_notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  CHECK (user_id IS NOT NULL OR email IS NOT NULL)
);
CREATE TABLE subscription_reminders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  amount numeric(14,2),
  currency_code char(3),
  renews_on date NOT NULL,
  remind_days_before integer NOT NULL DEFAULT 7
);
CREATE TABLE search_history (
  id bigserial PRIMARY KEY,
  user_id uuid REFERENCES users(id) ON DELETE CASCADE,
  session_id text,
  query text NOT NULL,
  country_code char(2),
  results integer,
  searched_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE user_preferences (
  user_id uuid PRIMARY KEY REFERENCES users(id) ON DELETE CASCADE,
  favourite_brands uuid[] NOT NULL DEFAULT '{}',
  favourite_categories uuid[] NOT NULL DEFAULT '{}',
  settings jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE marketing_consent (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL,
  user_id uuid REFERENCES users(id) ON DELETE SET NULL,
  channel text NOT NULL CHECK (channel IN ('email','web_push')),
  status text NOT NULL CHECK (status IN ('opted_in','opted_out')),
  source text NOT NULL,
  ip inet,
  changed_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (email, channel)
);
CREATE TABLE referrals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  referrer_id uuid NOT NULL REFERENCES users(id),
  referred_id uuid NOT NULL UNIQUE REFERENCES users(id),
  status text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','qualified','rejected')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE customer_enquiries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL,
  order_id uuid REFERENCES orders(id),
  subject text,
  body text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','answered','escalated','closed')),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE leads (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email citext NOT NULL,
  vendor text,
  category_id uuid REFERENCES categories(id),
  details jsonb NOT NULL DEFAULT '{}'::jsonb,
  consent boolean NOT NULL,
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','sent','accepted','rejected','paid')),
  commission numeric(14,2),
  created_at timestamptz NOT NULL DEFAULT now()
);

-- ───────────── Content, SEO, marketing (S16, S17) ─────────────
CREATE TABLE articles (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug text NOT NULL,
  language_code text NOT NULL DEFAULT 'en',
  kind text NOT NULL CHECK (kind IN ('comparison','buying_guide','alternatives','analysis','educational','faq')),
  title text NOT NULL,
  body_md text NOT NULL,
  product_ids uuid[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','verifying','approved','published','rejected','archived')),
  verification jsonb NOT NULL DEFAULT '{}'::jsonb,
  generated_by text,
  published_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (slug, language_code)
);
CREATE TABLE seo_metadata (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL CHECK (entity_type IN ('product','category','article','tool','page')),
  entity_id text NOT NULL,
  locale text NOT NULL,
  title text,
  description text,
  canonical_url text,
  robots text NOT NULL DEFAULT 'index,follow',
  structured_data jsonb,
  updated_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (entity_type, entity_id, locale)
);
CREATE TABLE campaigns (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  channel text NOT NULL,
  status text NOT NULL DEFAULT 'draft',
  budget numeric(14,2) NOT NULL DEFAULT 0,
  spend numeric(14,2) NOT NULL DEFAULT 0,
  starts_at timestamptz,
  ends_at timestamptz
);
CREATE TABLE social_posts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  campaign_id uuid REFERENCES campaigns(id),
  platform text NOT NULL CHECK (platform IN ('youtube','instagram','facebook','pinterest','linkedin','x','tiktok','other')),
  content jsonb NOT NULL,
  disclosure_included boolean NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','scheduled','published','failed','cancelled')),
  scheduled_for timestamptz,
  published_at timestamptz,
  platform_post_id text,
  metrics jsonb NOT NULL DEFAULT '{}'::jsonb
);
CREATE TABLE analytics_events (
  id bigserial PRIMARY KEY,
  event text NOT NULL,
  session_id text,
  user_id uuid,
  path text,
  country_code char(2),
  source text,
  medium text,
  props jsonb NOT NULL DEFAULT '{}'::jsonb,
  occurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX analytics_events_time ON analytics_events (occurred_at);
CREATE INDEX analytics_events_event_time ON analytics_events (event, occurred_at);

-- ───────────── Agents & orchestration (S19, S20, S21) ─────────────
CREATE TABLE agent_definitions (
  code text PRIMARY KEY,              -- A01..A60
  slug text NOT NULL UNIQUE,
  name text NOT NULL,
  department text NOT NULL,
  purpose text NOT NULL,
  schedule text NOT NULL,             -- editable without code (S20.8)
  timezone text NOT NULL DEFAULT 'UTC',
  permissions text[] NOT NULL,
  tools text[] NOT NULL,
  requires jsonb NOT NULL DEFAULT '[]'::jsonb,
  uses_llm boolean NOT NULL,
  financial boolean NOT NULL,
  daily_cost_limit_usd numeric(10,4) NOT NULL DEFAULT 0,
  retry_attempts integer NOT NULL DEFAULT 3,
  retry_backoff_ms integer NOT NULL DEFAULT 30000,
  enabled boolean NOT NULL DEFAULT true,
  paused boolean NOT NULL DEFAULT false,
  state text NOT NULL DEFAULT 'idle' CHECK (state IN ('running','scheduled','idle','waiting_dependency','failed','paused','disabled')),
  unmet_requirements text[] NOT NULL DEFAULT '{}',
  persistent_state jsonb NOT NULL DEFAULT '{}'::jsonb,
  last_run_at timestamptz,
  last_success_at timestamptz,
  next_run_at timestamptz,
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE agent_runs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_code text NOT NULL REFERENCES agent_definitions(code),
  job_id text,
  trigger text NOT NULL CHECK (trigger IN ('schedule','manual','event','retry','launch')),
  status text NOT NULL DEFAULT 'running' CHECK (status IN ('running','succeeded','failed','skipped')),
  attempt integer NOT NULL DEFAULT 1,
  started_at timestamptz NOT NULL DEFAULT now(),
  finished_at timestamptz,
  summary jsonb NOT NULL DEFAULT '{}'::jsonb,
  error text,
  cost_usd numeric(10,6) NOT NULL DEFAULT 0
);
CREATE INDEX agent_runs_agent_time ON agent_runs (agent_code, started_at DESC);
CREATE INDEX agent_runs_failed ON agent_runs (status, started_at DESC) WHERE status = 'failed';
CREATE TABLE agent_tasks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  agent_code text NOT NULL REFERENCES agent_definitions(code),
  created_by text NOT NULL,           -- another agent code or user id (inter-agent communication)
  kind text NOT NULL,
  payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','running','done','failed','dead_letter','cancelled')),
  attempts integer NOT NULL DEFAULT 0,
  last_error text,
  dedupe_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE agent_logs (
  id bigserial PRIMARY KEY,
  agent_code text NOT NULL,
  run_id uuid REFERENCES agent_runs(id) ON DELETE CASCADE,
  level text NOT NULL CHECK (level IN ('debug','info','warn','error')),
  message text NOT NULL,
  data jsonb,
  logged_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_logs_agent_time ON agent_logs (agent_code, logged_at DESC);
CREATE TABLE agent_costs (
  id bigserial PRIMARY KEY,
  agent_code text NOT NULL,
  run_id uuid REFERENCES agent_runs(id) ON DELETE SET NULL,
  provider text NOT NULL,
  model text,
  input_tokens integer NOT NULL DEFAULT 0,
  output_tokens integer NOT NULL DEFAULT 0,
  cost_usd numeric(10,6) NOT NULL,
  incurred_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX agent_costs_day ON agent_costs (agent_code, incurred_at);
CREATE TABLE scheduled_jobs (
  key text PRIMARY KEY,               -- stable repeatable-job key; prevents duplicates on restart (S29.3)
  agent_code text REFERENCES agent_definitions(code),
  cron text NOT NULL,
  timezone text NOT NULL DEFAULT 'UTC',
  enabled boolean NOT NULL DEFAULT true,
  registered_at timestamptz
);
CREATE TABLE system_settings (
  key text PRIMARY KEY,
  value jsonb NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  updated_by uuid REFERENCES users(id)
);

-- ───────────── Owner actions, approvals, credentials, audit (S22, S27) ─────────────
CREATE TABLE owner_actions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('kyc','otp','agreement','identity','payment_activation','bank','authorisation','financial_limit','dispute','legal','risk','credentials','other')),
  title text NOT NULL,
  reason text NOT NULL,
  service text NOT NULL,
  official_link text,
  information_needed text,
  commercial_consequence text,
  recommended_response text,
  continuation jsonb NOT NULL DEFAULT '{}'::jsonb,   -- {agent, task} to resume automatically
  urgency text NOT NULL DEFAULT 'normal' CHECK (urgency IN ('normal','urgent','critical')),
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','in_progress','done','dismissed')),
  created_by text NOT NULL,
  dedupe_key text UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  notified_at timestamptz
);
ALTER TABLE programme_applications ADD CONSTRAINT programme_applications_owner_action_fk FOREIGN KEY (owner_action_id) REFERENCES owner_actions(id);
CREATE TABLE approvals (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  subject_type text NOT NULL,
  subject_id text NOT NULL,
  requested_by text NOT NULL,
  decision text CHECK (decision IN ('approved','rejected')),
  decided_by uuid REFERENCES users(id),
  decided_at timestamptz,
  note text,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE integration_credentials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  integration text NOT NULL UNIQUE,     -- e.g. paypal, awin, youtube
  secret_ref text NOT NULL,             -- name of env var / secret-store key; NEVER the secret
  allowed_hosts text[] NOT NULL DEFAULT '{}',
  status text NOT NULL DEFAULT 'missing' CHECK (status IN ('missing','configured','verified','failed','revoked')),
  verified_at timestamptz,
  notes text
);
CREATE TABLE audit_logs (
  id bigserial PRIMARY KEY,
  actor text NOT NULL,                  -- user id, agent code, or 'system'
  action text NOT NULL,
  subject_type text,
  subject_id text,
  data jsonb,
  ip inet,
  at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX audit_logs_time ON audit_logs (at DESC);

-- ───────────── Persistent project task database (S30.3) ─────────────
CREATE TABLE project_tasks (
  id text PRIMARY KEY,                  -- requirement ID from REQUIREMENTS_CHECKLIST.md, e.g. S10.4
  title text NOT NULL,
  phase smallint,
  status text NOT NULL CHECK (status IN ('not_started','partial','done','awaiting_dependency','wont_do')),
  evidence text,
  updated_at timestamptz NOT NULL DEFAULT now()
);
