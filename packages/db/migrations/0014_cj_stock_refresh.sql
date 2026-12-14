-- CJ stock now comes from /product/stock/queryByVid (14 Dec 2026); re-read CJ products now instead of after the 6-hour pause.
UPDATE product_feeds SET last_run_at = NULL WHERE source = 'api:cj';
