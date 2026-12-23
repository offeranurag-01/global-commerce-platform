-- 23 Dec 2026: out-of-office notes and helpdesk ticket receipts were logged as prospect replies, so Admin and the
-- reports counted 2 "buyer replies" that were both automatic (a Chic Le Frique ticket receipt, a Factor Seven Seven OOO).
-- A18 now ignores them (isAutoReply). This removes the ones already logged and puts those prospects back to
-- "contacted" when no real reply is left, so reply counts are real. Only inbound rows with these subjects are touched.
CREATE TEMP TABLE auto_in ON COMMIT DROP AS
  SELECT id, prospect_id, buyer_prospect_id FROM outreach_log
  WHERE direction = 'in' AND (
    subject ~* '(out of (the )?office|\mOOO\M|automatic reply|auto.?reply|autoreply|auto.?response|away from (the )?office)'
    OR subject ~* '(ticket (has been |was )?(received|created|opened|logged)|\[#+[0-9]+#+\]|we have received your (e-?mail|message|request|enquiry|inquiry))');
DELETE FROM outreach_log WHERE id IN (SELECT id FROM auto_in);
UPDATE buyer_prospects b SET status = 'contacted', updated_at = now()
  WHERE b.status = 'replied' AND b.id IN (SELECT buyer_prospect_id FROM auto_in)
    AND NOT EXISTS (SELECT 1 FROM outreach_log l WHERE l.buyer_prospect_id = b.id AND l.direction = 'in');
UPDATE partner_prospects p SET status = 'contacted', updated_at = now()
  WHERE p.status = 'replied' AND p.id IN (SELECT prospect_id FROM auto_in)
    AND NOT EXISTS (SELECT 1 FROM outreach_log l WHERE l.prospect_id = p.id AND l.direction = 'in');
