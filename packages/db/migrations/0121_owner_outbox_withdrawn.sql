-- 29 Dec 2026: a queued outbox email can be withdrawn from Admin before A36 sends it (owner: two press emails needed PDFs).
-- Append-only: the status check gains 'withdrawn'; nothing else changes.
ALTER TABLE owner_outbox DROP CONSTRAINT IF EXISTS owner_outbox_status_check;
ALTER TABLE owner_outbox ADD CONSTRAINT owner_outbox_status_check CHECK (status IN ('queued','sent','failed','withdrawn'));
