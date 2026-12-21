-- Ad attribution for RFQs (traffic thread 21 Dec 2026: Meta "b2b-pilot" ad to /rfq/new; count RFQs per Rs 100).
-- Stores only the utm_source/utm_campaign the buyer arrived with; no personal data, no cookies.
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS utm_source text CHECK (utm_source IS NULL OR utm_source ~ '^[a-z0-9_.-]{1,60}$');
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS utm_campaign text CHECK (utm_campaign IS NULL OR utm_campaign ~ '^[a-z0-9_.-]{1,60}$');
