-- 23 Dec 2026: the owner outbox (sent from info@ by A36, 20 a run) queues deal desk emails, client and partner invitations
-- together. Replies to people who wrote to us and live-deal emails now go first; bulk invitations go last.
ALTER TABLE owner_outbox ADD COLUMN IF NOT EXISTS priority text NOT NULL DEFAULT 'normal';
ALTER TABLE owner_outbox DROP CONSTRAINT IF EXISTS owner_outbox_priority_check;
ALTER TABLE owner_outbox ADD CONSTRAINT owner_outbox_priority_check CHECK (priority IN ('reply','deal','normal','bulk'));
DROP INDEX IF EXISTS owner_outbox_queued_idx;
CREATE INDEX IF NOT EXISTS owner_outbox_queued_idx ON owner_outbox ((CASE priority WHEN 'reply' THEN 0 WHEN 'deal' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END), created_at) WHERE status = 'queued';
