-- A61 Growth Agent (owner request 14 Dec 2026): weekly targets from real data, featured products and deals.
CREATE TABLE growth_targets (
  period_start date NOT NULL,
  metric text NOT NULL,
  baseline numeric NOT NULL,
  target numeric NOT NULL,
  actual numeric NOT NULL DEFAULT 0,
  basis text NOT NULL,
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (period_start, metric)
);
ALTER TABLE products ADD COLUMN featured_rank integer, ADD COLUMN deal_pct numeric(5,2);
CREATE INDEX products_featured ON products (featured_rank) WHERE featured_rank IS NOT NULL;

-- Marketing (owner decisions 14 Dec 2026 4:42 PM IST): marketing agents on; every ad, social post and email campaign
-- is drafted by an agent and goes out only after the owner approves it in Admin -> Marketing.
ALTER TABLE social_posts DROP CONSTRAINT IF EXISTS social_posts_status_check;
ALTER TABLE social_posts ADD CONSTRAINT social_posts_status_check
  CHECK (status IN ('draft','approved','scheduled','published','failed','cancelled','rejected'));
ALTER TABLE social_posts ADD COLUMN product_id uuid REFERENCES products(id) ON DELETE SET NULL,
  ADD COLUMN created_by text, ADD COLUMN approved_by uuid REFERENCES users(id), ADD COLUMN approved_at timestamptz,
  ADD COLUMN error text, ADD COLUMN created_at timestamptz NOT NULL DEFAULT now();
CREATE INDEX social_posts_status ON social_posts (status, platform);

-- campaigns: kind 'meta_ads' (A39) or 'email' (A36). Status: draft, approved, active, paused, rejected, sending, sent, failed, ended.
ALTER TABLE campaigns ADD COLUMN kind text NOT NULL DEFAULT 'manual', ADD COLUMN payload jsonb NOT NULL DEFAULT '{}'::jsonb,
  ADD COLUMN platform_ids jsonb NOT NULL DEFAULT '{}'::jsonb, ADD COLUMN currency_code char(3), ADD COLUMN daily_budget numeric(14,2),
  ADD COLUMN created_by text, ADD COLUMN approved_by uuid REFERENCES users(id), ADD COLUMN approved_at timestamptz,
  ADD COLUMN error text, ADD COLUMN sent_count integer NOT NULL DEFAULT 0, ADD COLUMN created_at timestamptz NOT NULL DEFAULT now(),
  ADD COLUMN updated_at timestamptz NOT NULL DEFAULT now();
CREATE TABLE ad_spend_daily (
  day date NOT NULL, platform text NOT NULL, spend numeric(14,2) NOT NULL, currency_code char(3) NOT NULL,
  checked_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (day, platform)
);
CREATE TABLE campaign_recipients (
  campaign_id uuid NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE, email citext NOT NULL,
  status text NOT NULL, sent_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (campaign_id, email)
);
-- Newsletter double opt-in: an address becomes opted_in in marketing_consent only after clicking the emailed link.
CREATE TABLE newsletter_signups (
  token text PRIMARY KEY, email citext NOT NULL, ip inet, created_at timestamptz NOT NULL DEFAULT now(), confirmed_at timestamptz
);
ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing'));

-- Owner-authorised paid advertising budget: Rs 100 per day (owner message 14 Dec 2026). Editable in Admin -> Settings -> Budgets.
INSERT INTO budgets (key, amount, currency_code) VALUES ('paid_ads_daily_inr', 100, 'INR')
  ON CONFLICT (key) DO UPDATE SET amount = 100, updated_at = now();

-- Schedules (seed never overwrites schedules): drafts daily, publishers and the ad spend guard hourly.
UPDATE agent_definitions SET schedule='0 3 * * *' WHERE code='A30';
UPDATE agent_definitions SET schedule='25 * * * *' WHERE code='A33';
UPDATE agent_definitions SET schedule='35 * * * *' WHERE code='A34';
UPDATE agent_definitions SET schedule='45 * * * *' WHERE code='A36';
UPDATE agent_definitions SET schedule='20 * * * *' WHERE code='A39';
-- One-click unsubscribe token for marketing email (set when an address opts in).
ALTER TABLE marketing_consent ADD COLUMN stop_token text UNIQUE;
