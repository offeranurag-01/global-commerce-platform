-- A09 validates up to 200 products a run; 1000 a day stopped it after five runs while the catalogue grows (14 Dec 2026).
UPDATE business_targets SET value = 5000 WHERE key = 'daily_validate_cap' AND value < 5000;
