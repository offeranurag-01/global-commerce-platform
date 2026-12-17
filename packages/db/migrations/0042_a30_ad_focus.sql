-- Traffic thread 17 Dec 2026: for 3 days A30's daily own-product post rotates through the 4 carousel-ad products
-- (shawl, cat paws mug, manicure set, card wallet), linking with utm_campaign=a30-newyear, to reinforce the ad.
INSERT INTO system_settings (key, value) VALUES ('a30_focus', jsonb_build_object(
  'slugSuffixes', '["1a7b635e","c20ba77a","ece687be","215ca1ea"]'::jsonb,
  'campaign', 'a30-newyear', 'delivery', 'usually 1-2 weeks', 'until', '2026-12-20T09:00:00Z'))
ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value;
