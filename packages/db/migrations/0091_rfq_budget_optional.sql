-- 23 Dec 2026: many buyers don't know or won't share a price ceiling with a new company, so a business RFQ may leave it empty.
-- Price watches and find-it requests still always set one (their APIs require it). The CHECK (max_price > 0) still applies when it is set.
ALTER TABLE shopping_requests ALTER COLUMN max_price DROP NOT NULL;
