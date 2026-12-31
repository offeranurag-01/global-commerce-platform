-- 29 Dec 2026 (owner: "A daily international purchasing opportunity newsletter"): its own sign-up list, separate from the weekly
-- shopping picks, because consent for one is not consent for the other. Double opt-in, own one-click stop link.
CREATE TABLE opportunity_signups (
  token text PRIMARY KEY, email citext NOT NULL, ip inet, source text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(), confirmed_at timestamptz
);
CREATE INDEX opportunity_signups_email ON opportunity_signups (email, created_at);
CREATE TABLE opportunity_subscribers (
  email citext PRIMARY KEY, status text NOT NULL CHECK (status IN ('opted_in','opted_out')), consent_text text NOT NULL, source text NOT NULL DEFAULT '', ip inet,
  stop_token text NOT NULL UNIQUE, created_at timestamptz NOT NULL DEFAULT now(), changed_at timestamptz NOT NULL DEFAULT now()
);
-- One issue a day, written after every line was read again at its source. Sent on its own date only, never later.
CREATE TABLE opportunity_issues (
  issue_date date PRIMARY KEY, subject text NOT NULL, body text NOT NULL, created_by text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), withdrawn_at timestamptz
);
-- The row is written before the email goes, so nobody can get one issue twice.
CREATE TABLE opportunity_recipients (
  issue_date date NOT NULL REFERENCES opportunity_issues(issue_date), email citext NOT NULL, status text NOT NULL DEFAULT 'sending', at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (issue_date, email)
);
