-- Traffic thread 17 Dec 2026: carousel ad 120254909188330684 (creative 899495736588751) in campaign 120254890249860684,
-- built by hand with the owner's approval. A14 watches its 4 own US products (stock, price); A39 leaves the campaign alone.
INSERT INTO system_settings (key, value) VALUES ('ads_watch', jsonb_build_object(
  'ad', '120254909188330684', 'externalCampaigns', jsonb_build_array('120254890249860684'),
  'slugSuffixes', jsonb_build_array('1a7b635e', 'c20ba77a', 'ece687be', '215ca1ea'), 'baseline', '{}'::jsonb))
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_at = now();
