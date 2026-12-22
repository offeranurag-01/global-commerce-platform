-- Owner 22 Dec 2026 16:09-16:10 UTC: "I need all countries search all products, not one country per day" and "make each agent
-- for each country, then you don't have to spend so much". One row per country we may email: a country agent with its own free
-- source position (Wikidata page), its own paid-search turn and trade-sector turn, and its daily results. All country agents
-- share A37/A20's code and scheduler (no separate processes). Rows are created by the worker from @gacp/core's country rule.
CREATE TABLE IF NOT EXISTS country_agents (
  country_code      text PRIMARY KEY,
  free_source       text,                 -- 'wikidata', 'sam' (US), 'none' (the free source has no companies there)
  wd_offset         integer NOT NULL DEFAULT 0,
  wd_done_at        timestamptz,          -- every Wikidata page read; starts again after 30 days
  last_run_at       timestamptz,
  last_added        integer NOT NULL DEFAULT 0,
  companies_added   integer NOT NULL DEFAULT 0,
  last_error        text,
  paid_sector_turn  integer NOT NULL DEFAULT 0,
  last_paid_at      timestamptz,
  last_paid_sector  text,
  paid_searches     integer NOT NULL DEFAULT 0,
  paid_added        integer NOT NULL DEFAULT 0,
  updated_at        timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS country_agents_due ON country_agents (last_run_at NULLS FIRST);
