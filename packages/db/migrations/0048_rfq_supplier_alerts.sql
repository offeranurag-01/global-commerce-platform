-- Owner item 4 (17 Dec 2026): onboard independent suppliers. Verified portal suppliers get one daily email digest of new
-- confirmed business RFQs that match what they sell and where they ship (no buyer email, company or budget). They can switch
-- it off in the supplier portal. A40 sends it after its RFQ work.
ALTER TABLE supplier_accounts
  ADD COLUMN rfq_alerts boolean NOT NULL DEFAULT true,
  ADD COLUMN last_rfq_alert_at timestamptz;
