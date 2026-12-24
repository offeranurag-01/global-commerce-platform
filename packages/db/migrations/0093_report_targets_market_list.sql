-- 24 Dec 2026 (owner "Check" on the 23 Dec daily report; coordinator's five points).
-- 1. The Admin market list (demand_focus) was never saved, so the team chain showed only shop searches. Seed it with the owner's
--    23 Dec list (rice, vegetables, all FMCG, hair care, beauty, ayurvedic wellness, most-in-demand goods). Only if no list exists:
--    a list set in Admin is never overwritten. It steers searches only; it is never worded to anyone as "buyers are asking".
INSERT INTO system_settings (key, value, updated_at) VALUES ('demand_focus', jsonb_build_object('topics', jsonb_build_array(
  'rice', 'spices', 'fresh vegetables and fruit', 'fmcg packaged food', 'frozen halal buffalo meat', 'hair care products',
  'beauty and cosmetics', 'ayurvedic wellness products', 'machinery and electrical equipment', 'iron and steel products',
  'cotton yarn and textiles', 'pharmaceuticals', 'plastics and packaging', 'paper and paperboard', 'moringa and vegetable powders')), now())
ON CONFLICT (key) DO NOTHING;

-- 2. The December USD 5,000 revenue target was closed by the owner on 23 Dec (5:46 PM IST). The target is now USD 300,000 of
--    order value (GMV) in January 2027, from any number of orders. GMV is never our revenue.
UPDATE business_targets SET value = 0, note = 'December USD 5,000 target closed by the owner 23 Dec 2026; see gmv_target_2027_01' WHERE key = 'monthly_revenue_usd';
INSERT INTO business_targets (key, value, unit, note) VALUES ('gmv_target_2027_01', 300000, 'USD',
  'Owner 23 Dec 2026: USD 300,000 order value (GMV) in January 2027, from any number of orders; deals from the first week of January')
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, note = EXCLUDED.note;

INSERT INTO audit_logs (actor, action, subject_type, subject_id, data)
VALUES ('system', 'report_targets', 'setting', 'business_targets', '{"monthly_revenue_usd":0,"gmv_target_2027_01":300000,"demand_focus":"seeded if empty"}');
