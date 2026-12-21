-- A63 Growth Research (owner 21 Dec 2026, 9:52 PM IST): a 24/7 research agent for new ways to get customers and sales.
-- The owner approved paid AI for it (9:54 PM IST) on the condition that its spend comes back as results; the daily cap was
-- approved on a decision card before merge. Its own limit lives in agent_definitions.daily_cost_limit_usd (USD 2.00/day,
-- inserted from the code registry at boot); A63 halves it after 7 days with no results. The shared daily AI budget grows by
-- the same amount so the other agents keep their share.
UPDATE budgets SET amount = amount + 2, updated_at = now() WHERE key = 'ai_daily_usd';
INSERT INTO system_settings (key, value) VALUES ('growth_research', '{"updatedAt":null,"findings":[],"demandKeywords":[]}'::jsonb) ON CONFLICT (key) DO NOTHING;
