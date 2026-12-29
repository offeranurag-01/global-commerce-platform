-- Owner 28 Dec 2026, 7:17 PM IST: "First put all agents at website and hold project agents". Buyer needs (item, spec,
-- quantity, place, date) and our own supplier book live on the site, and each need is matched to suppliers by plain rules
-- (packages/core needs-match.ts), with no AI. Rows come from an Admin import of the threads' requirement list and supplier
-- book (never from git: the repository is public) and from open tenders already read under their own licences.
-- No contact details are stored here: emails and phones stay in the threads' files and in buyer_prospects.
CREATE TABLE IF NOT EXISTS site_needs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source       text NOT NULL CHECK (source IN ('list','tender')),
  record       text NOT NULL CHECK (length(record) BETWEEN 1 AND 120),
  buyer_name   text,
  country_code char(2),
  item         text NOT NULL CHECK (length(item) BETWEEN 1 AND 1000),
  spec         text,
  quantity     text,
  place        text,
  needed_by    text,
  closes_at    timestamptz,
  trade        text,
  owner_thread text,
  notice_url   text,
  state        text NOT NULL DEFAULT 'open' CHECK (state IN ('open','complete','closed')),
  missing      text[] NOT NULL DEFAULT '{}',
  tender_id    uuid REFERENCES open_tenders(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (source, record)
);
CREATE INDEX IF NOT EXISTS site_needs_open ON site_needs (state, country_code);

CREATE TABLE IF NOT EXISTS book_suppliers (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  book_no       text NOT NULL UNIQUE CHECK (length(book_no) BETWEEN 1 AND 40),
  company       text NOT NULL CHECK (length(company) BETWEEN 1 AND 300),
  products      text NOT NULL DEFAULT '',
  country_code  char(2),
  trade         text,
  product_group text,
  status        text,
  website       text,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS site_need_matches (
  need_id     uuid NOT NULL REFERENCES site_needs(id) ON DELETE CASCADE,
  supplier_id uuid NOT NULL REFERENCES book_suppliers(id) ON DELETE CASCADE,
  score       int NOT NULL,
  reason      text NOT NULL,
  taken_by    text,                 -- supplier is on the outreach hold list (a team holds it): shown, never emailed, not counted as matched
  created_at  timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (need_id, supplier_id)
);
