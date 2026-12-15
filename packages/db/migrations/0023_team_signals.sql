-- Owner, 15 Dec 2026: agents check what is working every day and pass it to each other. A07 now refreshes the shared
-- team signals every 6 hours (was daily at 01:00), unless the owner changed the schedule.
UPDATE agent_definitions SET schedule = '0 */6 * * *', updated_at = now() WHERE code = 'A07' AND schedule = '0 1 * * *';
