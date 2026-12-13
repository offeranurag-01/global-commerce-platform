-- Checkout (S15): which provider handled the order, and the capture id for reconciliation.
ALTER TABLE orders ADD COLUMN payment_provider text NOT NULL DEFAULT 'paypal' CHECK (payment_provider IN ('paypal','billdesk'));
ALTER TABLE orders ADD COLUMN payment_mode text CHECK (payment_mode IN ('sandbox','live'));
ALTER TABLE orders ADD COLUMN provider_capture_id text UNIQUE;
CREATE INDEX orders_status_time ON orders (status, created_at DESC);
