-- Supplier catalogue link (owner 18 Dec 2026: more ways to get supplier data for RFQs). A supplier can give a link to its
-- own catalogue CSV (e.g. a Google Sheet published as CSV); BuySense re-reads it once a day with the same checks as an upload.
ALTER TABLE supplier_accounts
  ADD COLUMN catalog_feed_url text CHECK (catalog_feed_url IS NULL OR catalog_feed_url ~ '^https://'),
  ADD COLUMN catalog_feed_synced_at timestamptz,
  ADD COLUMN catalog_feed_result jsonb;
