-- BuySense API + MCP server, Phase C of the owner's procurement mandate (17 Dec 2026; D17).
-- Developers create keys from a signed-in BuySense account. Only a SHA-256 of each key is stored; the key is shown once.
-- Free beta: limits per key per day and per minute. Usage is metered per key, day and endpoint for future usage billing
-- (prices are the owner's decision; nothing is charged by this migration).
CREATE TABLE api_keys (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  name text NOT NULL,
  prefix text NOT NULL UNIQUE,
  key_hash text NOT NULL UNIQUE,
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','revoked')),
  daily_limit integer NOT NULL DEFAULT 1000 CHECK (daily_limit >= 0),
  per_minute integer NOT NULL DEFAULT 60 CHECK (per_minute >= 1),
  created_at timestamptz NOT NULL DEFAULT now(),
  last_used_at timestamptz,
  revoked_at timestamptz
);
CREATE INDEX api_keys_user ON api_keys (user_id, created_at DESC);

CREATE TABLE api_usage_daily (
  key_id uuid NOT NULL REFERENCES api_keys(id) ON DELETE CASCADE,
  day date NOT NULL,
  endpoint text NOT NULL,
  calls integer NOT NULL DEFAULT 0,
  errors integer NOT NULL DEFAULT 0,
  PRIMARY KEY (key_id, day, endpoint)
);
CREATE INDEX api_usage_daily_day ON api_usage_daily (day);
