-- Owner-approved $1B GMV strategy (17 Dec 2026, section 5): the GMV log counts ONLY orders backed by a purchase order,
-- an invoice or a written supplier confirmation. The owner records which, with a reference, when confirming an RFQ order.
-- GMV is never revenue. Shop orders count from verified PayPal capture (paid_at), which is the invoice of record.
ALTER TABLE rfq_quotes
  ADD COLUMN order_confirmed_at timestamptz,
  ADD COLUMN gmv_evidence text CHECK (gmv_evidence IN ('purchase_order','invoice','supplier_confirmation')),
  ADD COLUMN gmv_evidence_ref text CHECK (char_length(gmv_evidence_ref) <= 200),
  ADD CONSTRAINT rfq_confirmed_has_evidence CHECK (order_confirmed_at IS NULL OR (gmv_evidence IS NOT NULL AND gmv_evidence_ref IS NOT NULL));

-- Channel partners (sourcing agents, procurement consultancies, trading houses) are reached through the buyer outreach
-- pipeline with their own email; audience tells them apart.
ALTER TABLE buyer_prospects ADD COLUMN audience text NOT NULL DEFAULT 'buyer' CHECK (audience IN ('buyer','channel_partner'));
