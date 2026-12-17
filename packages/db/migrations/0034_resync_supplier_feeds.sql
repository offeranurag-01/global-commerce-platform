-- 17 Dec 2026: supplier items with unknown delivery cost are now priced over a flat estimate (importer). Start a fresh
-- supplier pass on the next A06 run instead of waiting up to 6 hours.
UPDATE product_feeds SET last_run_at = NULL WHERE source LIKE 'api:%' AND resume_offset = 0;
