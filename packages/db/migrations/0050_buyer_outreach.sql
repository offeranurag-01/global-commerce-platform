-- Owner item 6 (17 Dec 2026 11:21 UTC card "Yes, 25 a day"): buyer email outreach worldwide, 25 a day.
-- Businesses that may need to buy in bulk (offices, shops, clinics, schools, hotels, workshops) at the general or purchasing
-- address published on their OWN website. Countries where B2B cold email with opt-out is allowed: US, CA, GB, AU, NZ, IN, AE, SG.
-- No EU until a lawyer confirms. One email plus at most one follow-up; any reply or opt-out stops it; shared suppression list.
CREATE TABLE buyer_prospects (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL,
  website text NOT NULL,
  host text NOT NULL UNIQUE,
  country_code char(2) NOT NULL,
  segment text NOT NULL,
  needs text[] NOT NULL DEFAULT '{}',
  contact_email citext,
  contact_source text,
  discovered_by text NOT NULL,
  status text NOT NULL DEFAULT 'prospect' CHECK (status IN ('prospect','contacted','replied','signed_up','not_suitable')),
  last_contacted_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX buyer_prospects_status ON buyer_prospects (status, created_at);

-- Buyer emails are logged next to supplier emails; supplier counts exclude them so the two caps stay separate.
ALTER TABLE outreach_log ADD COLUMN buyer_prospect_id uuid REFERENCES buyer_prospects(id) ON DELETE CASCADE;
CREATE INDEX outreach_log_buyer ON outreach_log (buyer_prospect_id, created_at) WHERE buyer_prospect_id IS NOT NULL;

ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update','newsletter_confirm','marketing','referral','account_code','account_notice','request_confirm','request_match','business_quote','supplier_outreach','supplier_notice','rfq_quote','buyer_outreach'));

INSERT INTO system_settings (key, value) VALUES ('buyer_outreach', jsonb_build_object(
  'enabled', true,
  'startDate', '2026-12-17',
  'ramp', '[25]'::jsonb,
  'rampStepDays', 14,
  'followUpDays', '[7]'::jsonb,
  'countries', '["US","CA","GB","AU","NZ","IN","AE","SG"]'::jsonb,
  'postalAddress', 'Shashwatek Innovations Pvt Ltd, C-6 Lohia Path, Lucknow, Uttar Pradesh 226010, India',
  'signature', 'BuySense team'))
ON CONFLICT (key) DO NOTHING;
