-- Supplier outreach by A37 (owner decisions 17 Dec 2026: OK to email prospective suppliers after seeing the template;
-- cap raised to 50-75 a day, sent from info@buysense.online). Ramp 25 → 50 → 75 to protect the new domain's reputation.
-- Only business addresses published on the supplier's own website, on the same domain. Opt-out link + "reply to stop";
-- any reply ends automated follow-ups; at most 2 follow-ups. Suppressed addresses are never emailed again.
ALTER TABLE partner_prospects ADD COLUMN IF NOT EXISTS contact_email citext;
ALTER TABLE partner_prospects ADD COLUMN IF NOT EXISTS contact_source text;
ALTER TABLE partner_prospects ADD COLUMN IF NOT EXISTS contact_lookup_at timestamptz;
ALTER TABLE outreach_log ADD COLUMN IF NOT EXISTS to_email citext;
ALTER TABLE outreach_log ADD COLUMN IF NOT EXISTS step integer;
CREATE INDEX IF NOT EXISTS outreach_log_prospect ON outreach_log (prospect_id, created_at);

CREATE TABLE outreach_suppressions (
  email citext PRIMARY KEY,
  reason text NOT NULL CHECK (reason IN ('opt_out','replied_stop','bounce','owner')),
  created_at timestamptz NOT NULL DEFAULT now()
);

INSERT INTO system_settings (key, value) VALUES ('supplier_outreach', jsonb_build_object(
  'enabled', true,
  'startDate', '2026-12-17',
  'ramp', '[25, 50, 75]'::jsonb,
  'rampStepDays', 2,
  'followUpDays', '[5, 12]'::jsonb,
  'postalAddress', 'Shashwatek Innovations Pvt Ltd, C-6 Lohia Path, Lucknow, Uttar Pradesh 226010, India',
  'signature', 'BuySense sourcing team'))
ON CONFLICT (key) DO NOTHING;

-- A37 now runs hourly in US business hours on weekdays (14:20-22:20 UTC), sending a share of the day's cap each run.
UPDATE agent_definitions SET schedule='20 14-22 * * 1-5', updated_at = now() WHERE code='A37';
