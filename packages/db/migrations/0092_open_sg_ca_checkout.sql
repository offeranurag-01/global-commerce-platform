-- 24 Dec 2026, owner in the project chat: "Singapore canada .. go ahead" (opening own-product checkout there).
-- A15 then creates Singapore and Canada offers from real supplier freight quotes (packages/db/src/country-offers.ts).
-- Switch either one off again in Admin → Countries; its offers close on A15's next run and checkout refuses at once.
UPDATE countries SET direct_sales_enabled = true WHERE code IN ('SG', 'CA');
INSERT INTO audit_logs (actor, action, subject_type, subject_id, data)
SELECT 'system', 'country_direct_sales', 'country', code, jsonb_build_object('directSalesEnabled', true, 'source', 'migration 0092, owner approval 24 Dec 2026')
  FROM countries WHERE code IN ('SG', 'CA');
