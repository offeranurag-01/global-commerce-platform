-- Owner 21 Dec 2026: supplier fees are agreed project by project / business to business, with no percentage in the contract
-- (supplier terms version 2026-12-21). The old per-supplier limits (RFQ 0.5-1%, Business 1-2%) blocked the owner when
-- verifying suppliers. A fee agreed in writing may now be 0.5% to 10% (the same guard rails as the per-RFQ fee); the
-- written-agreement reference stays required.
ALTER TABLE supplier_accounts DROP CONSTRAINT IF EXISTS supplier_accounts_rfq_rate_check;
ALTER TABLE supplier_accounts DROP CONSTRAINT IF EXISTS supplier_accounts_business_rate_check;
ALTER TABLE supplier_accounts ADD CONSTRAINT supplier_rfq_rate_range CHECK (rfq_rate IS NULL OR (rfq_rate >= 0.005 AND rfq_rate <= 0.1));
ALTER TABLE supplier_accounts ADD CONSTRAINT supplier_business_rate_range CHECK (business_rate IS NULL OR (business_rate >= 0.005 AND business_rate <= 0.1));
