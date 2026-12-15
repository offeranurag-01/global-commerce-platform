-- A24 / A28: Google Search Console data (real data from the owner's verified property only).
CREATE TABLE search_performance_daily (
  day date PRIMARY KEY,
  clicks integer NOT NULL, impressions integer NOT NULL, ctr numeric(6,4) NOT NULL, position numeric(6,2) NOT NULL,
  fetched_at timestamptz NOT NULL DEFAULT now()
);
CREATE TABLE search_queries (
  query text PRIMARY KEY,
  top_page text,
  clicks integer NOT NULL, impressions integer NOT NULL, ctr numeric(6,4) NOT NULL, position numeric(6,2) NOT NULL,
  period_start date NOT NULL, period_end date NOT NULL,
  opportunity text,                -- A24: 'page_two' | 'low_ctr' | 'no_page' | null
  opportunity_score numeric(10,2),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX search_queries_opp ON search_queries (opportunity_score DESC NULLS LAST);
UPDATE agent_definitions SET schedule = '0 10 * * *' WHERE code = 'A24';
UPDATE agent_definitions SET schedule = '30 2 * * *' WHERE code = 'A28';
