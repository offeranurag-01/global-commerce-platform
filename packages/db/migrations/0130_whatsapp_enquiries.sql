-- 31 Dec 2026 (owner's mission, point 5): one row per WhatsApp person we have sorted as a BuySense buyer or supplier, or as not ours.
-- Sorted by fixed rules or by an admin; no AI. The words stay in whatsapp_messages (encrypted). Nothing is sent because of a row here.
CREATE TABLE IF NOT EXISTS whatsapp_enquiries (
  contact text PRIMARY KEY CHECK (contact ~ '^([1-9][0-9]{7,14}|[A-Z]{2}[.](ENT[.])?[A-Za-z0-9]{1,128})$'),
  kind text NOT NULL CHECK (kind IN ('buyer','supplier','other')),
  sorted_by text NOT NULL CHECK (sorted_by IN ('rule','admin')),
  reason text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')),
  assigned_to text,
  follow_up_at timestamptz,
  is_synthetic boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_enquiries_due ON whatsapp_enquiries (follow_up_at) WHERE status = 'open' AND kind <> 'other';
