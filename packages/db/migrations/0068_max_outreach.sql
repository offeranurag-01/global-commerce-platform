-- Owner 21 Dec 2026 12:52 + 12:58 UTC: "daily max emails should go now", split "buyers 600 now and suppliers 200".
-- Buyer stream (buyers, partners, consultants) 600 a day, supplier stream 200 a day, every day. The 1,000/24h Hostinger
-- mailbox keeps 200 for replies and site emails (mailboxRoom stops outreach before the limit). Auto-holds on bounces (>3%),
-- complaints (>0.1%) and server throttling stay on.
UPDATE system_settings SET value = (value - 'rampHeld') || jsonb_build_object(
  'linear', jsonb_build_object('startDate', '2026-12-21', 'start', CASE key WHEN 'buyer_outreach' THEN 600 ELSE 200 END, 'perDay', 0, 'max', CASE key WHEN 'buyer_outreach' THEN 600 ELSE 200 END),
  'health', jsonb_build_object('maxBounceRate', 0.03, 'maxComplaintRate', 0.001, 'minSample', 50, 'mailboxDailyLimit', 1000, 'mailboxReserve', 200)),
  updated_at = now()
WHERE key IN ('buyer_outreach', 'supplier_outreach');

-- Owner 12:58 UTC: "buyers can be our sellers for their products, but not for all companies: when we get an enquiry for
-- their product we contact them". Each buyer keeps what it makes or sells; a matching RFQ turns it into a supplier prospect.
ALTER TABLE buyer_prospects ADD COLUMN sells text[] NOT NULL DEFAULT '{}';
CREATE INDEX buyer_prospects_sells ON buyer_prospects USING gin (sells);
ALTER TABLE shopping_requests ADD COLUMN sellers_matched_at timestamptz;
