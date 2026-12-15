-- 15 Dec 2026 (owner: "check for this type of threats in future and secure the website"). S27.
-- security_events: scanner probes, rate-limit hits, temporary IP blocks and auth lockouts, written by the web shield and the
-- auth controller and read by A55. IPs are stored only as a salted, truncated hash (ip_hash), never in clear.
CREATE TABLE IF NOT EXISTS security_events (
  id bigserial PRIMARY KEY,
  at timestamptz NOT NULL DEFAULT now(),
  kind text NOT NULL,            -- probe | rate_limited | ip_blocked | login_locked | mfa_locked
  ip_hash text,
  path text,
  ua text,
  detail jsonb
);
CREATE INDEX IF NOT EXISTS security_events_at ON security_events (at DESC);
CREATE INDEX IF NOT EXISTS security_events_kind_at ON security_events (kind, at DESC);
-- Lets a future click burst be traced to one source (or many) without storing the visitor's IP.
ALTER TABLE affiliate_clicks ADD COLUMN IF NOT EXISTS ip_hash text;
-- A55 now watches for probes, click bursts and lockouts every hour (was once a day).
UPDATE agent_definitions SET schedule = '17 * * * *' WHERE code = 'A55' AND schedule = '0 0 * * *';
