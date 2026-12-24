-- Where each quote request came from (replaces old PR 56, which used 0067 and could no longer merge).
-- Stores only the utm_source/utm_campaign tags of the link the buyer clicked; no personal data, no cookies.
-- 0095 is reserved for the affiliate programme.
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS utm_source text CHECK (utm_source IS NULL OR utm_source ~ '^[a-z0-9_.-]{1,60}$');
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS utm_campaign text CHECK (utm_campaign IS NULL OR utm_campaign ~ '^[a-z0-9_.-]{1,60}$');
