-- Owner 17 Dec 2026 17:39 UTC: buyer emails 75 a day from 18 Dec, then +5 a day up to 300-500 a day, without being
-- marked as spam. Replaces the flat 25/day. Ceiling set to 400 (inside the owner's range and well under the mailbox's
-- 1,000 messages/24 h, which supplier outreach and order emails share). The ramp holds automatically (and the owner is
-- told) if bounces pass 3%, spam complaints pass 0.1% or the mail server throttles.
UPDATE system_settings SET value = value || jsonb_build_object(
  'linear', jsonb_build_object('startDate', '2026-12-18', 'start', 75, 'perDay', 5, 'max', 400),
  'health', jsonb_build_object('maxBounceRate', 0.03, 'maxComplaintRate', 0.001, 'minSample', 50, 'mailboxDailyLimit', 1000, 'mailboxReserve', 100)),
  updated_at = now()
WHERE key = 'buyer_outreach';

-- Replies that report spam or abuse count as complaints (the mailbox has no feedback loop), and suppress the address.
ALTER TABLE outreach_suppressions DROP CONSTRAINT IF EXISTS outreach_suppressions_reason_check;
ALTER TABLE outreach_suppressions ADD CONSTRAINT outreach_suppressions_reason_check CHECK (reason IN ('opt_out','replied_stop','bounce','owner','complaint'));
