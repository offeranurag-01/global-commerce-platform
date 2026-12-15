-- 15 Dec 2026: the site never counted visits (the client tracker was not wired). Cookie-free aggregate counts recorded by
-- the server for every page request from a browser: no IP, no cookie, no identifier; bots excluded by user agent.
CREATE TABLE IF NOT EXISTS page_views_daily (
  day date NOT NULL, path text NOT NULL, source text NOT NULL, country_code text NOT NULL DEFAULT '',
  views integer NOT NULL DEFAULT 0, PRIMARY KEY (day, path, source, country_code)
);
