-- Owner item 8 (17 Dec 2026): supplier commission terms approved by the founder ("Approve with defaults").
-- Suppliers accept the published terms (/supplier/terms) in the portal; acceptance is stored with the version it covers.
-- A supplier-specific rate (inside the owner's ranges) needs a written agreement reference; otherwise the standard rate applies.
-- When a buyer proceeds with a quote, the commission that would apply is recorded on the quote. It is NOT revenue until the
-- order is paid, delivered and past the 30-day return window.
ALTER TABLE supplier_accounts
  ADD COLUMN terms_version text,
  ADD COLUMN terms_accepted_at timestamptz,
  ADD COLUMN terms_accepted_by uuid REFERENCES users(id),
  ADD COLUMN rfq_rate numeric(6,5) CHECK (rfq_rate IS NULL OR (rfq_rate >= 0.005 AND rfq_rate <= 0.01)),
  ADD COLUMN business_rate numeric(6,5) CHECK (business_rate IS NULL OR (business_rate >= 0.01 AND business_rate <= 0.02)),
  ADD COLUMN rate_agreement_ref text,
  ADD CONSTRAINT supplier_custom_rate_needs_ref CHECK ((rfq_rate IS NULL AND business_rate IS NULL) OR rate_agreement_ref IS NOT NULL);

ALTER TABLE rfq_quotes
  ADD COLUMN commission_kind text CHECK (commission_kind IS NULL OR commission_kind IN ('rfq', 'business', 'savings')),
  ADD COLUMN commission_rate numeric(6,5),
  ADD COLUMN commission_amount numeric(14,2),
  ADD COLUMN commission_ref text;
