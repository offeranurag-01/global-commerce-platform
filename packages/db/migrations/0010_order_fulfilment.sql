-- Manual fulfilment of direct-sale orders (S7, S15): customer order emails and tracking links.
ALTER TABLE email_log DROP CONSTRAINT IF EXISTS email_log_kind_check;
ALTER TABLE email_log ADD CONSTRAINT email_log_kind_check
  CHECK (kind IN ('selftest','alert_confirm','price_alert','support_reply','owner_report','order_confirmation','order_shipped','order_update'));
ALTER TABLE shipment_tracking ADD COLUMN tracking_url text CHECK (tracking_url IS NULL OR tracking_url LIKE 'https://%');
ALTER TABLE orders ADD COLUMN shipped_at timestamptz, ADD COLUMN delivered_at timestamptz, ADD COLUMN fulfilment_note text;

-- Catalogue flow for launch: A06 runs every 15 minutes in small slices (was daily); the feed's own category text is kept so
-- A10 can categorise products whose titles do not name a subcategory.
UPDATE agent_definitions SET schedule='*/15 * * * *' WHERE code='A06' AND schedule='0 0 * * *';
ALTER TABLE products ADD COLUMN source_category text;
-- Owner decision 14 Dec 2026: publish threshold 40 for launch (S9.4 keeps it configurable; Admin → Settings → Targets).
UPDATE business_targets SET value=40, note='S9.4 (owner set 40 for launch, 14 Dec 2026)' WHERE key='publish_threshold' AND value=70;
