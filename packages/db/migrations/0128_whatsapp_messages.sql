-- 29 Dec 2026 (owner: read and answer WhatsApp messages through Meta's official connection). One row per message, in or out.
-- contact = phone number, or the id WhatsApp gives us for a person who hides the number behind a username.
-- The text is stored encrypted (body_enc). Rows are deleted after 12 months. Nothing is written here until WHATSAPP_API=on.
CREATE TABLE IF NOT EXISTS whatsapp_messages (
  id bigserial PRIMARY KEY,
  wa_message_id text UNIQUE,
  request_id text UNIQUE,
  contact text NOT NULL CHECK (contact ~ '^([1-9][0-9]{7,14}|[A-Z]{2}[.](ENT[.])?[A-Za-z0-9]{1,128})$'),
  contact_name text,
  direction text NOT NULL CHECK (direction IN ('in','out')),
  origin text NOT NULL CHECK (origin IN ('customer','site','phone_app')),
  type text NOT NULL DEFAULT 'text',
  body_enc text,
  is_stop boolean NOT NULL DEFAULT false,
  status text NOT NULL CHECK (status IN ('received','sending','sent','delivered','read','failed','unknown')),
  error text,
  sent_by uuid,
  is_synthetic boolean NOT NULL DEFAULT false,
  at timestamptz NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS whatsapp_messages_contact ON whatsapp_messages (contact, at DESC);
CREATE INDEX IF NOT EXISTS whatsapp_messages_at ON whatsapp_messages (at);

-- 31 Dec 2026 (owner: start messages too): someone may invite us in writing, e.g. a supplier's email "please write to me on WhatsApp".
-- Such a consent keeps where and when they said so in wording.
ALTER TABLE whatsapp_consents DROP CONSTRAINT IF EXISTS whatsapp_consents_source_check;
ALTER TABLE whatsapp_consents ADD CONSTRAINT whatsapp_consents_source_check CHECK (source IN ('rfq','supplier','invited'));
