-- A63 Growth Research (owner 21 Dec 2026, 9:52 PM IST; reworked 10:03 PM IST): daily study of our own data plus a creative
-- step, and fresh web research once a week. Most days cost a few cents; the research day costs about $1.
-- The owner approved paid AI for it (9:54 PM IST) on the condition that its spend comes back as results; the daily cap was
-- approved on a decision card before merge. Its own limit lives in agent_definitions.daily_cost_limit_usd (USD 1.50/day ceiling,
-- inserted from the code registry at boot); A63 halves it after 7 days with no results. The shared daily AI budget grows by
-- the same amount so the other agents keep their share.
UPDATE budgets SET amount = amount + 1.5, updated_at = now() WHERE key = 'ai_daily_usd';
INSERT INTO system_settings (key, value) VALUES ('growth_research', '{"updatedAt":null,"findings":[],"demandKeywords":[]}'::jsonb) ON CONFLICT (key) DO NOTHING;
