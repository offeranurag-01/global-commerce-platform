-- Owner 22 Dec 2026 ("whoever bids for a tender has to buy from somewhere"; all countries except Pakistan): companies that
-- just WON a public goods or works contract are buyers with a known, current need. A37 collects recent awards from open
-- sources (UK Contracts Finder, OGL v3; World Bank contract awards, CC BY 4.0; AusTender contract notices, CC BY 3.0 AU),
-- finds the winner's own website and the business email published there, and emails it once about that contract.
CREATE TABLE IF NOT EXISTS contract_awards (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source        text NOT NULL CHECK (source IN ('contracts_finder','world_bank','austender')),
  external_id   text NOT NULL,
  notice_url    text,
  buyer_name    text,
  winner_name   text NOT NULL,
  winner_country char(2),
  title         text NOT NULL,
  category      text NOT NULL CHECK (category IN ('goods','works')),
  value         numeric,
  currency      text,
  awarded_on    date,
  status        text NOT NULL DEFAULT 'new' CHECK (status IN ('new','looking','found','no_email','no_website','skipped','prospect')),
  note          text,
  website       text,
  host          text,
  checked_at    timestamptz,
  buyer_prospect_id uuid REFERENCES buyer_prospects(id) ON DELETE SET NULL,
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);
CREATE INDEX IF NOT EXISTS contract_awards_new ON contract_awards (created_at) WHERE status = 'new';

ALTER TABLE buyer_prospects ADD COLUMN IF NOT EXISTS award_id uuid REFERENCES contract_awards(id) ON DELETE SET NULL;
