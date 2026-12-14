-- CJ: 25 products per import run instead of 10 (about 3 CJ calls each at 1/s), so the owner's 133 picks arrive in ~1.5 h, not ~4 h.
UPDATE product_feeds SET max_rows_per_run = 25 WHERE source = 'api:cj' AND max_rows_per_run < 25;
