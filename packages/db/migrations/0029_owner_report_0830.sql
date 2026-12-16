-- Owner, 16 Dec 2026: the daily report arrives by email at 08:30 IST (A60), unless the owner changed the schedule.
UPDATE agent_definitions SET schedule = '30 8 * * *', updated_at = now() WHERE code = 'A60' AND schedule = '0 8 * * *';
