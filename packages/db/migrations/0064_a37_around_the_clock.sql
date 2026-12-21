-- Owner standing rule (16 Dec 2026): all agents work 24/7. A37 now runs every hour, every day: buyer discovery runs
-- around the clock; emails are still only sent on weekdays 06:00-22:59 UTC (business hours in our target countries).
UPDATE agent_definitions SET schedule='20 * * * *', updated_at = now() WHERE code='A37';
