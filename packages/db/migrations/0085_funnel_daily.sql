-- 23 Dec 2026: shop funnel steps after the product page, counted cookie-free like page_views_daily (no IP, no cookie,
-- no identifier, so no consent needed): Buy now clicks, checkout opens, and checkouts blocked because direct checkout
-- is not open for the shopper's country. Admin -> Growth -> Shop funnel reads it.
CREATE TABLE IF NOT EXISTS funnel_daily (
  day date NOT NULL, step text NOT NULL CHECK (step IN ('buy_now_click','checkout_open','checkout_blocked')),
  country_code text NOT NULL DEFAULT '', n integer NOT NULL DEFAULT 0,
  PRIMARY KEY (day, step, country_code)
);
