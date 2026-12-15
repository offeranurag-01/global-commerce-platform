-- 15 Dec 2026 (owner: "out of 135 clicks... may be our agent visited"): tag each click so bots, link checkers and our own
-- traffic never count as shoppers. Older rows have no user agent; for them "from a BuySense page" (referrer) is the test.
ALTER TABLE affiliate_clicks ADD COLUMN IF NOT EXISTS is_bot boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS ua_class text, ADD COLUMN IF NOT EXISTS internal boolean NOT NULL DEFAULT false;
