-- Owner 24 Dec 2026 4:06-4:07 PM IST: options to pause or remove suppliers and affiliates, and to delete business RFQs that
-- are of no use. "removed" is final: off the site for good, while their quotes, orders and earned commission stay on record.
ALTER TABLE supplier_accounts DROP CONSTRAINT IF EXISTS supplier_accounts_status_check;
ALTER TABLE supplier_accounts ADD CONSTRAINT supplier_accounts_status_check CHECK (status IN ('pending','verified','rejected','suspended','removed'));
ALTER TABLE affiliate_accounts DROP CONSTRAINT IF EXISTS affiliate_accounts_status_check;
ALTER TABLE affiliate_accounts ADD CONSTRAINT affiliate_accounts_status_check CHECK (status IN ('active','suspended','removed'));
-- A business RFQ with supplier quotes, our own quotes or an order is archived (kept, closed, out of the lists), never deleted.
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS archived_at timestamptz;
ALTER TABLE shopping_requests ADD COLUMN IF NOT EXISTS archived_note text;
