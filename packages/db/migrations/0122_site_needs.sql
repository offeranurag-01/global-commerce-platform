-- Owner 28 Dec 2026, 7:17 PM IST: "First put all agents at website and hold project agents". Buyer needs (item, spec,
-- quantity, place, date) and our own supplier book live on the site, and each need is matched to suppliers by plain rules
-- (packages/core needs-match.ts), with no AI. Rows come from an Admin import of the threads' requirement list and supplier
-- book (never from git: the repository is public) and from open tenders already read under their own licences.
-- No contact details are stored here: emails and phones stay in the threads' files and in buyer_prospects.
CREATE TABLE IF NOT EXISTS site_needs (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  source       text NOT NULL CHECK (source IN ('list','tender','page')),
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
  evidence     text,                 -- 'page' rows: the page's own sentence the need was read from (checked to be on the page)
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

-- 29 Dec 2026 (owner 10:39 AM: "lets start private buyers and sellers search"; coordinator: B2 is the main work): company
-- purchasing, vendor and "what we buy" pages that the teams found, read once a week by A64 within robots.txt. A need is
-- saved only with a sentence that is really on the page. Page text is untrusted data; nobody is emailed from here.
CREATE TABLE IF NOT EXISTS purchase_pages (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  url           text NOT NULL UNIQUE CHECK (url ~ '^https?://' AND length(url) <= 600),
  company       text CHECK (length(company) <= 300),
  country_code  char(2),
  trade         text,
  source_code   text CHECK (length(source_code) <= 20),
  added_by      text CHECK (length(added_by) <= 60),
  state         text NOT NULL DEFAULT 'active' CHECK (state IN ('active','blocked','gone','off')),
  last_read_at  timestamptz,
  last_status   text,
  last_hash     text,
  needs_found   int NOT NULL DEFAULT 0,
  created_at    timestamptz NOT NULL DEFAULT now(),
  updated_at    timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS purchase_pages_due ON purchase_pages (state, last_read_at NULLS FIRST);
ALTER TABLE site_needs ADD COLUMN IF NOT EXISTS page_id uuid REFERENCES purchase_pages(id) ON DELETE SET NULL;
