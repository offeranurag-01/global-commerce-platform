-- Owner 22 Dec 2026 13:32 UTC: A63 Growth Research may spend at most USD 7 per calendar month (enforced in code before every
-- call). On 21 Dec (0069) the shared daily AI cap was raised by USD 1.50 for A63's $1.50/day. A63 now averages about
-- USD 0.25/day, so the cap goes back down by USD 1.25: the freed money is NOT handed to other agents (owner has not decided that).
UPDATE budgets SET amount = greatest(amount - 1.25, 1.5), updated_at = now() WHERE key = 'ai_daily_usd';
