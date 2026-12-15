-- AI agents started 15 Dec 2026 (owner's Anthropic key). Schedules (seed does not update schedules).
UPDATE agent_definitions SET schedule = '0 7 * * 1' WHERE code = 'A20';
UPDATE agent_definitions SET schedule = '15 3 * * *' WHERE code = 'A40';
CREATE INDEX IF NOT EXISTS articles_status ON articles (status, published_at DESC);
