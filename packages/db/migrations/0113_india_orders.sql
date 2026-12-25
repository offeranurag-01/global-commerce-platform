-- India online checkout for our own products (jars, plants, terrariums) through Cashfree (owner, 25 Dec 2026).
-- Totals are computed on the server from packages/core own-products-in.ts. An order becomes 'paid' ONLY after the server has
-- read the order back from Cashfree (GET /pg/orders) with status PAID and the same amount and currency; never from the return page.
-- No card or bank details are stored here: the buyer pays on Cashfree's own page.
CREATE TABLE IF NOT EXISTS india_orders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_ref text NOT NULL UNIQUE CHECK (order_ref ~ '^[A-Za-z0-9_-]{3,45}$'),
  idempotency_key text NOT NULL UNIQUE,
  items jsonb NOT NULL,
  items_inr numeric(12,2) NOT NULL CHECK (items_inr >= 0),
  gst_included_inr numeric(12,2) NOT NULL CHECK (gst_included_inr >= 0),
  delivery_inr numeric(12,2) NOT NULL CHECK (delivery_inr >= 0),
  total_inr numeric(12,2) NOT NULL CHECK (total_inr >= 1),
  customer_name text NOT NULL,
  customer_email text NOT NULL,
  customer_phone text NOT NULL,
  -- Delivery address, encrypted at rest like orders.shipping_address_enc.
  address_enc text NOT NULL,
  status text NOT NULL DEFAULT 'created' CHECK (status IN ('created','payment_pending','paid','failed','expired','cancelled','shipped','delivered','refunded')),
  cf_env text NOT NULL CHECK (cf_env IN ('sandbox','production')),
  cf_order_id text,
  cf_payment_id text,
  paid_at timestamptz,
  -- Paid in Cashfree's sandbox, or by an admin testing the live site: never counted as a sale.
  is_test boolean NOT NULL DEFAULT false,
  notified_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS india_orders_status ON india_orders (status, created_at DESC);

-- Each verified webhook once (Cashfree may send the same event again).
CREATE TABLE IF NOT EXISTS cashfree_webhook_events (
  id bigserial PRIMARY KEY,
  event_key text NOT NULL UNIQUE,
  event_type text NOT NULL,
  order_ref text,
  received_at timestamptz NOT NULL DEFAULT now()
);
