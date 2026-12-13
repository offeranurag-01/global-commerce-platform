-- 'provisional': the account exists and the programme's own terms allow promoting with our id while it
-- reviews the site (e.g. Amazon Associates needs qualifying sales within 180 days before final approval).
-- Treated like approved for building links and importing commissions. An admin sets it deliberately.
ALTER TABLE affiliate_programmes DROP CONSTRAINT IF EXISTS affiliate_programmes_status_check;
ALTER TABLE affiliate_programmes ADD CONSTRAINT affiliate_programmes_status_check CHECK (status IN (
  'research_candidate','verifying','eligible','ineligible','ready_to_apply','awaiting_owner',
  'applied','pending','provisional','approved','rejected','integrated','suspended'));
