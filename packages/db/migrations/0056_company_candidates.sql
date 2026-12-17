-- Owner 17 Dec 2026 17:49 UTC: find company contacts for free, worldwide (17:51 UTC), the right way: companies come from
-- free official/open datasets (Wikidata CC0 first; Companies House, SEC EDGAR, OpenCorporates when keys/terms allow),
-- and the email is read from the company's OWN website contact/about pages by a polite crawler (robots.txt respected,
-- role addresses only, MX checked, sites with "do not harvest" notices skipped). Never scraped, leaked or bought lists.
-- EU companies are not queued until a lawyer confirms. Sending still goes only to countries in buyer_outreach.countries.
CREATE TABLE company_candidates (
  id bigserial PRIMARY KEY,
  source text NOT NULL,                 -- 'wikidata', later 'companies_house', 'sec_edgar', ...
  external_id text NOT NULL,
  name text NOT NULL,
  website text NOT NULL,
  host text NOT NULL,
  country_code char(2),
  industry text,
  role text NOT NULL CHECK (role IN ('buyer','supplier')),
  segment text,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','found','no_email','blocked','error','skipped')),
  contact_email citext,
  contact_source text,
  note text,
  checked_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, external_id)
);
CREATE INDEX company_candidates_queue ON company_candidates (status, created_at);
CREATE UNIQUE INDEX company_candidates_host ON company_candidates (host);
