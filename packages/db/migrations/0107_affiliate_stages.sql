-- Owner 24 Dec 2026: help every affiliate to a first promotion, a first real visitor and a first sale, each stage tracked on its own.
ALTER TABLE affiliate_accounts
  ADD COLUMN link_copied_at timestamptz,          -- first time they copied or shared one of their links in the panel
  ADD COLUMN first_post_url text CHECK (length(first_post_url) <= 500), -- the public post they told us about
  ADD COLUMN first_post_at timestamptz,           -- when they gave us the link
  ADD COLUMN first_post_checked_at timestamptz;   -- when a person opened it and saw the post
-- Clicks where a person really used the page (scrolled, tapped, typed or stayed 5 seconds); never more than the clicks.
ALTER TABLE affiliate_visits_daily
  ADD COLUMN qualified integer NOT NULL DEFAULT 0 CHECK (qualified >= 0 AND qualified <= visits);
