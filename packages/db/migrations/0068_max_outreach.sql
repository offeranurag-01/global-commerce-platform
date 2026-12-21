-- Owner 21 Dec 2026 12:52 UTC: "increase outreach and prospects now and daily max emails should go now".
-- Each outreach stream (buyers incl. partners/consultants, suppliers) may send up to 400 a day from today, every day.
-- The 1,000/24h Hostinger mailbox keeps 200 for replies and site emails (mailboxRoom stops outreach before the limit).
-- Auto-holds on bounces (>3%), complaints (>0.1%) and server throttling stay on.
UPDATE system_settings SET value = (value - 'rampHeld') || jsonb_build_object(
  'linear', jsonb_build_object('startDate', '2026-12-21', 'start', 400, 'perDay', 0, 'max', 400),
  'health', jsonb_build_object('maxBounceRate', 0.03, 'maxComplaintRate', 0.001, 'minSample', 50, 'mailboxDailyLimit', 1000, 'mailboxReserve', 200)),
  updated_at = now()
WHERE key IN ('buyer_outreach', 'supplier_outreach');
