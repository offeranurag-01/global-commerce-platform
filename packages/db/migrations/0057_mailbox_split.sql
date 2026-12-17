-- Owner 17 Dec 2026 17:54 UTC: the 1,000/day Hostinger mailbox is split 250 buyer emails, 250 supplier emails, 250 kept
-- for replies (the rest is headroom for order, login and RFQ emails). Both outreach streams warm up the same way:
-- 75 a day from 18 Dec, +5 a day, up to 250, and hold automatically on bounces (>3%), complaints (>0.1%) or throttling.
UPDATE system_settings SET value = value || jsonb_build_object(
  'linear', jsonb_build_object('startDate', '2026-12-18', 'start', 75, 'perDay', 5, 'max', 250),
  'health', jsonb_build_object('maxBounceRate', 0.03, 'maxComplaintRate', 0.001, 'minSample', 50, 'mailboxDailyLimit', 1000, 'mailboxReserve', 250)),
  updated_at = now()
WHERE key IN ('buyer_outreach', 'supplier_outreach');
