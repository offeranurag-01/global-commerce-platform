-- Owner 17 Dec 2026 ("Autonomous CEO" mandate), Phase A: shared records for the procurement platform.
-- 1) partner_prospects: suppliers and affiliate programmes found by A20/A16, with evidence. A row is never a partner:
--    status moves to 'approved' only when an approval is actually seen (email, network status) and status_evidence says where.
CREATE TABLE partner_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind text NOT NULL CHECK (kind IN ('manufacturer','distributor','wholesaler','dropship','print_on_demand','affiliate_network','affiliate_programme','digital','software','other')),
  name text NOT NULL,
  website text NOT NULL,
  host text NOT NULL UNIQUE,
  country_code char(2),
  categories text[] NOT NULL DEFAULT '{}',
  api_url text, feed_url text,
  commission text, requirements text, fulfilment text, how_to_join text,
  source_url text, network text, network_id text,
  discovered_by text NOT NULL,
  status text NOT NULL DEFAULT 'prospect' CHECK (status IN ('prospect','contacted','replied','applied','approved','rejected','not_suitable')),
  status_evidence text,
  last_contacted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX partner_prospects_status ON partner_prospects (status, created_at);

-- 2) outreach_log: every message to or from a prospect (sent only under the owner's outreach decision).
CREATE TABLE outreach_log (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  prospect_id uuid REFERENCES partner_prospects(id) ON DELETE CASCADE,
  direction text NOT NULL CHECK (direction IN ('out','in')),
  channel text NOT NULL DEFAULT 'email',
  subject text, body text,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','failed','received')),
  created_by text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz
);
CREATE INDEX outreach_log_day ON outreach_log (direction, status, created_at);

-- 3) business_quotes: BuySense's own priced quote on a business RFQ, from a live own-product offer. Prepared by A40 with
--    deterministic pricing (the site price; margin must be positive); sent to the buyer ONLY after the owner approves.
CREATE TABLE business_quotes (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  request_id uuid NOT NULL REFERENCES shopping_requests(id) ON DELETE CASCADE,
  offer_id uuid NOT NULL REFERENCES offers(id),
  product_id uuid NOT NULL REFERENCES products(id),
  quantity int NOT NULL CHECK (quantity > 0),
  currency_code char(3) NOT NULL,
  unit_price numeric(14,2) NOT NULL CHECK (unit_price > 0),
  unit_cost numeric(14,2) NOT NULL,
  total numeric(14,2) NOT NULL,
  margin numeric(14,2) NOT NULL,
  status text NOT NULL DEFAULT 'draft' CHECK (status IN ('draft','sent','accepted','declined','withdrawn','expired')),
  decided_by text,
  valid_until timestamptz NOT NULL DEFAULT now() + interval '7 days',
  created_at timestamptz NOT NULL DEFAULT now(),
  sent_at timestamptz,
  UNIQUE (request_id, offer_id)
);
CREATE INDEX business_quotes_status ON business_quotes (status, created_at);

-- 4) experiments: weekly keep/kill experiments (owner: measure, discontinue what does not produce value).
--    metric is one of the keys A61 knows how to measure from real rows; result is filled by A61, never typed in.
CREATE TABLE experiments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  hypothesis text NOT NULL,
  metric text NOT NULL CHECK (metric IN ('rfq_confirmed','early_access_signups','paid_orders','shopper_clicks','page_views_rfq','page_views_divisions','quote_requests_sent')),
  starts_on date NOT NULL,
  ends_on date NOT NULL,
  baseline numeric, target numeric, result numeric,
  decision text NOT NULL DEFAULT 'running' CHECK (decision IN ('running','keep','kill','extend')),
  owner_agent text NOT NULL DEFAULT 'A61',
  notes text,
  created_at timestamptz NOT NULL DEFAULT now(),
  measured_at timestamptz,
  decided_at timestamptz
);

ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach'));

-- Partner discovery runs daily (owner: "continuously discover"), one supplier type per day; still within the AI budget.
UPDATE agent_definitions SET schedule = '0 7 * * *', updated_at = now() WHERE code = 'A20';

-- First three weekly experiments (owner: weekly experiments, keep what produces measurable value). Results are measured by
-- A61 from real rows; targets are small on purpose because traffic is still small.
INSERT INTO experiments (name, hypothesis, metric, starts_on, ends_on, target, notes) VALUES
 ('RFQ promoted in social posts', 'Posting the free RFQ page to US small-business audiences brings confirmed business requests.', 'rfq_confirmed', current_date, current_date + 6, 3, 'Traffic thread adds /rfq/new to daily posts.'),
 ('Quote analyser as a free tool', 'A free supplier-quote comparison tool attracts business visitors to the division pages.', 'page_views_divisions', current_date, current_date + 6, 200, 'Listed with the free tools and in posts.'),
 ('Early access lists show demand', 'Visitors sign up for unbuilt Business/AI/API features, telling us what to build next.', 'early_access_signups', current_date, current_date + 6, 10, NULL);
