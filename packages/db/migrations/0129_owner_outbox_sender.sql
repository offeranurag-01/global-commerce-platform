-- Owner 31 Dec 2026: emails to buyers and sellers show "Team BuySense"; press, talks and partner emails keep the owner's
-- name. The sender name is chosen per queued email; empty means Team BuySense.
ALTER TABLE owner_outbox ADD COLUMN IF NOT EXISTS from_name text CHECK (from_name IS NULL OR length(from_name) <= 60);
