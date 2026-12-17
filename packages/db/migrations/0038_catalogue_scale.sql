-- Owner 17 Dec 2026: 1,000-2,000 marketable products in 7 days, then keep adding daily what the market asks.
-- The 2 US partner feeds take 250 rows a run (500 caused 504s on 14 Dec; 150 elsewhere). The CJ slice stays 25 a run
-- (~2.5 min each, every 15 min = up to 2,400 a day); A62 now fills My Products from market demand.
UPDATE product_feeds SET max_rows_per_run = 250 WHERE source = 'url' AND country_code = 'US' AND max_rows_per_run < 250;
