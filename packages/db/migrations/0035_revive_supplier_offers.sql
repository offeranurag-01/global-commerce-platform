-- 17 Dec 2026: A14 marked supplier (CJ/Printful/Printify) offers stale by their price date, which only changes when A15
-- reprices, so they dropped off the storefront right after going live. Offers the supplier confirmed in the last 2 days
-- go back to pending; A09 re-activates priced ones on its next run and A14 brings their products back in stock.
UPDATE offers SET status = 'pending'
 WHERE status = 'stale' AND model IN ('dropship', 'print_on_demand') AND last_verified_at > now() - interval '2 days';
