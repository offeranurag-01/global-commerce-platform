-- Owner 31 Dec 2026 (1:22 PM, permanent): on a PRIVATE request, suppliers quote to BuySense and the buyer gets only OUR
-- quotation, after the owner has approved our price. A supplier's portal quote therefore waits here until the owner sets
-- BuySense's price (supplier price + our margin); only then does the buyer see it, without the supplier's name, contact,
-- site or own price. Tenders are unchanged (firms bid themselves; they never come through rfq_quotes).
ALTER TABLE rfq_quotes
  ADD COLUMN IF NOT EXISTS our_unit_price numeric(14,2) CHECK (our_unit_price IS NULL OR our_unit_price > 0),
  ADD COLUMN IF NOT EXISTS our_shipping numeric(14,2) CHECK (our_shipping IS NULL OR our_shipping >= 0),
  ADD COLUMN IF NOT EXISTS our_tax numeric(14,2) CHECK (our_tax IS NULL OR our_tax >= 0),
  ADD COLUMN IF NOT EXISTS our_fees numeric(14,2) CHECK (our_fees IS NULL OR our_fees >= 0),
  ADD COLUMN IF NOT EXISTS our_lead_days integer CHECK (our_lead_days IS NULL OR our_lead_days >= 0),
  ADD COLUMN IF NOT EXISTS our_valid_until date,
  ADD COLUMN IF NOT EXISTS our_note text,
  ADD COLUMN IF NOT EXISTS our_approved_at timestamptz,
  ADD COLUMN IF NOT EXISTS our_approved_by text;
CREATE INDEX IF NOT EXISTS rfq_quotes_waiting_price ON rfq_quotes (created_at) WHERE status = 'submitted' AND our_approved_at IS NULL;
