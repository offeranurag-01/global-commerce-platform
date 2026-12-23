-- Owner 23 Dec 07:19 UTC: "focus on getting sales from any products any country". Open tenders and purchase requests that
-- buyers published themselves, from open-licence sources (UK Contracts Finder, OGL v3; Open Contracting registry publishers
-- whose own licence allows reuse), become "asked now" buyer leads (need_level 'asked').
CREATE TABLE IF NOT EXISTS open_tenders (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source        text NOT NULL,
  external_id   text NOT NULL,
  country_code  char(2),
  buyer_name    text,
  title         text NOT NULL,
  category      text,
  trade         text,
  value         numeric,
  currency      text,
  closes_at     timestamptz,
  published_on  date,
  notice_url    text,
  contact_email citext,
  status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new','prospect','skipped')),
  note          text,
  buyer_prospect_id uuid REFERENCES buyer_prospects(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);
CREATE INDEX IF NOT EXISTS open_tenders_new ON open_tenders (created_at) WHERE status = 'new';
ALTER TABLE buyer_prospects ADD COLUMN IF NOT EXISTS tender_id uuid REFERENCES open_tenders(id) ON DELETE SET NULL;
