-- Owner 17 Dec 2026 10:57 UTC: target buyers and suppliers all over the world.
-- A37 supplier outreach now runs 06:20-22:20 UTC on weekdays (Asia afternoon, Europe, US business hours) instead of US hours only.
-- The daily cap (25 -> 50 -> 75) is unchanged; the same number of emails is spread over more runs.
UPDATE agent_definitions SET schedule='20 6-22 * * 1-5', updated_at = now() WHERE code='A37';
