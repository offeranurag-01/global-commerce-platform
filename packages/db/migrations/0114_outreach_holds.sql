-- Outreach holds (25 Dec 2026): domains or single addresses that a thread writes to by hand from info@. Every automatic
-- stream (A37 suppliers, buyer outreach and campaigns, follow-ups, seller match, award and tender finders) skips them;
-- the owner outbox ("Send email from info@") does not. Domain and address values are lower case; a domain covers subdomains.
-- Rows are added from Admin (audited); held_until NULL = until removed.
CREATE TABLE IF NOT EXISTS outreach_holds (
  target text PRIMARY KEY CHECK (target = lower(target) AND length(target) BETWEEN 3 AND 254),
  reason text NOT NULL CHECK (length(reason) BETWEEN 3 AND 300),
  held_until date,
  created_by uuid,
  created_at timestamptz NOT NULL DEFAULT now()
);
