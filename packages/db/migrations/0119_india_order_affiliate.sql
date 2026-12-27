-- 27 Dec 2026: an online order in India (Cashfree) remembers the affiliate link that brought the buyer, as orders.affiliate_code
-- already does for the other countries. The sale is kept in affiliate_sales under the order reference, once per order.
ALTER TABLE india_orders ADD COLUMN IF NOT EXISTS affiliate_code text;
CREATE UNIQUE INDEX IF NOT EXISTS affiliate_sales_order_ref ON affiliate_sales (reference) WHERE source = 'order' AND reference IS NOT NULL;
-- An 'order' sale points at orders (order_id) or, for India, at india_orders (the order reference).
ALTER TABLE affiliate_sales DROP CONSTRAINT IF EXISTS affiliate_sales_check;
ALTER TABLE affiliate_sales ADD CONSTRAINT affiliate_sales_check
  CHECK (CASE WHEN source = 'order' THEN order_id IS NOT NULL OR reference IS NOT NULL ELSE order_id IS NULL END);
