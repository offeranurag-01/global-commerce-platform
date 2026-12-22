-- 22 Dec 2026 (owner OK, growth idea 1): a search with no results offers "we'll find it for you in 24 hours". Those
-- requests are marked source 'empty_search' so A40 sends them a first answer (sellers found by web search) like business RFQs.
ALTER TABLE shopping_requests DROP CONSTRAINT IF EXISTS shopping_requests_source_check;
ALTER TABLE shopping_requests ADD CONSTRAINT shopping_requests_source_check CHECK (source IN ('site','watch','extension','widget','api','empty_search'));
