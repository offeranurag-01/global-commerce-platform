-- Owner 18 Dec 2026 ("for every supplier we have option to set on rfq side"; card "Yes, fee set per RFQ"):
-- BuySense states its fee on each business RFQ before suppliers quote (terms version 2026-12-18). The fee a supplier saw when
-- quoting is kept on the quote, so it can never be added or raised afterwards.
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS rfq_fee_rate numeric(6,5) CHECK (rfq_fee_rate IS NULL OR (rfq_fee_rate >= 0.005 AND rfq_fee_rate <= 0.1));
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS rfq_fee_set_at timestamptz;
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS rfq_fee_set_by uuid REFERENCES users(id) ON DELETE SET NULL;
ALTER TABLE rfq_quotes ADD COLUMN IF NOT EXISTS fee_rate_shown numeric(6,5);
