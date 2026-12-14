-- Smaller Awin import slices: 500 rows per run kept the shared web process busy for minutes (504s, 14 Dec).
UPDATE product_feeds SET max_rows_per_run = 150 WHERE source = 'url' AND max_rows_per_run > 150;
-- Offers wrongly marked stale by another feed of the same merchant (fixed in code) go back to pending; their own feed re-verifies them.
UPDATE offers SET status = 'pending' WHERE status = 'stale' AND last_verified_at > now() - interval '2 days'
  AND import_batch_id IN (SELECT b.id FROM import_batches b JOIN product_feeds f ON f.id = b.feed_id WHERE f.last_status LIKE 'ok:%');
