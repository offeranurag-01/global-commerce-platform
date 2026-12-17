-- Owner item 10 (17 Dec 2026): US domestic fulfilment suppliers. A verified portal supplier's US-stocked items can be sold in
-- the shop as dropship offers, but only after the owner records the supplier's written dropship agreement (binding: owner only).
-- Items go through the normal pipeline: feed importer → A10 category → A15 price from cost → A09 publish. Orders are placed with
-- the supplier by the owner (A42), as for every other supplier; nothing is ordered or paid automatically.
ALTER TABLE product_feeds DROP CONSTRAINT IF EXISTS product_feeds_source_check;
ALTER TABLE product_feeds ADD CONSTRAINT product_feeds_source_check CHECK (source IN ('url','api:cj','api:printful','api:printify','portal'));

ALTER TABLE supplier_catalog_items ADD COLUMN us_shipping numeric(10,2) CHECK (us_shipping IS NULL OR us_shipping >= 0);

ALTER TABLE supplier_accounts
  ADD COLUMN shop_listing text NOT NULL DEFAULT 'off' CHECK (shop_listing IN ('off','on')),
  ADD COLUMN shop_agreement_note text,
  ADD COLUMN shop_agreement_at timestamptz,
  ADD COLUMN shop_agreement_by uuid REFERENCES users(id),
  ADD COLUMN shop_supplier_id uuid REFERENCES suppliers(id),
  ADD COLUMN shop_feed_id uuid REFERENCES product_feeds(id),
  ADD COLUMN shop_synced_at timestamptz,
  ADD COLUMN shop_sync_result jsonb;
