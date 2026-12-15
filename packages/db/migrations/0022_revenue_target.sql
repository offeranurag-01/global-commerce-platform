-- Owner request 15 Dec 2026: USD 5,000 revenue in December; agents work toward it around the clock.
-- Revenue = affiliate commission (not reversed) + direct-sale gross margin. Merchant GMV is never counted (S23.2).
INSERT INTO business_targets (key, value, unit, note) VALUES ('monthly_revenue_usd', 5000, 'USD', 'Owner target for December 2026 (15 Dec): commission + direct-sale margin, not GMV')
  ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, note = EXCLUDED.note;
CREATE TABLE IF NOT EXISTS monthly_targets (
  month date NOT NULL, metric text NOT NULL, target numeric NOT NULL, actual numeric NOT NULL DEFAULT 0,
  detail jsonb NOT NULL DEFAULT '{}'::jsonb, basis text NOT NULL, updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (month, metric)
);
-- A39 daily report: clicks and cost per click from Meta insights, next to spend.
ALTER TABLE ad_spend_daily ADD COLUMN IF NOT EXISTS clicks integer, ADD COLUMN IF NOT EXISTS link_clicks integer,
  ADD COLUMN IF NOT EXISTS impressions integer, ADD COLUMN IF NOT EXISTS cpc numeric(14,4);
-- "Work 24x7": the Growth Agent re-checks the target and pace every hour instead of every 6 hours (unless the owner changed it).
UPDATE agent_definitions SET schedule = '15 * * * *', updated_at = now() WHERE code = 'A61' AND schedule = '15 */6 * * *';
