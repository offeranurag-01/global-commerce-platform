-- Supplier catalogues read through an API (CJdropshipping, Printful, Printify) instead of a feed file.
-- A06 asks the supplier client for items when source is not 'url'. Credentials stay in env.
ALTER TABLE product_feeds ADD COLUMN source text NOT NULL DEFAULT 'url'
  CHECK (source IN ('url','api:cj','api:printful','api:printify'));
