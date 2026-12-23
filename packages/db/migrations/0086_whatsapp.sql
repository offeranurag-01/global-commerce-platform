-- 23 Dec 2026 (owner): "Chat on WhatsApp" button clicks join the cookie-free shop funnel, and people can opt in to
-- WhatsApp contact on the quote request and supplier forms. We keep the number, the exact wording they agreed to and
-- when; withdrawn_at is set when they reply STOP or ask by email. No row means no consent: never message that number first.
ALTER TABLE funnel_daily DROP CONSTRAINT IF EXISTS funnel_daily_step_check;
ALTER TABLE funnel_daily ADD CONSTRAINT funnel_daily_step_check CHECK (step IN ('buy_now_click','checkout_open','checkout_blocked','whatsapp_click'));

CREATE TABLE IF NOT EXISTS whatsapp_consents (
  id bigserial PRIMARY KEY,
  phone text NOT NULL CHECK (phone ~ '^[1-9][0-9]{7,14}$'),
  email text,
  source text NOT NULL CHECK (source IN ('rfq','supplier')),
  source_id text,
  wording text NOT NULL,
  wording_version text NOT NULL,
  consented_at timestamptz NOT NULL DEFAULT now(),
  withdrawn_at timestamptz
);
CREATE INDEX IF NOT EXISTS whatsapp_consents_phone ON whatsapp_consents (phone);
