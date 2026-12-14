-- One "all markets" template per programme: NULL country codes now count as equal, so
-- re-saving a template (Admin or Awin sync) updates it instead of adding a duplicate.
DELETE FROM affiliate_link_templates t USING affiliate_link_templates u
 WHERE t.programme_id = u.programme_id AND t.country_code IS NULL AND u.country_code IS NULL AND t.id < u.id;
ALTER TABLE affiliate_link_templates DROP CONSTRAINT IF EXISTS affiliate_link_templates_programme_id_country_code_key;
ALTER TABLE affiliate_link_templates ADD CONSTRAINT affiliate_link_templates_programme_country_key UNIQUE NULLS NOT DISTINCT (programme_id, country_code);
