-- Bug fix (17 Dec 2026): A37's contact lookup ran with too small an output budget and found no addresses, and each
-- prospect is only looked up once. Let prospects still without a published address be looked up again.
UPDATE partner_prospects SET contact_lookup_at = NULL WHERE contact_email IS NULL AND status = 'prospect';
