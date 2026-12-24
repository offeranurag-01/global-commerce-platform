-- Owner 24 Dec 2026 ("apply everywhere"): consultants can be removed for good, like suppliers and affiliates.
-- Removing keeps the account row, its RFQs and enquiries; the code stops working.
ALTER TABLE consultant_accounts DROP CONSTRAINT IF EXISTS consultant_accounts_status_check;
ALTER TABLE consultant_accounts ADD CONSTRAINT consultant_accounts_status_check CHECK (status IN ('pending','verified','rejected','suspended','removed'));
