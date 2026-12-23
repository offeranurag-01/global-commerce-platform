-- 23 Dec 2026: the Neon free plan gives 100 compute hours a month, and the database sleeps only after 5 idle minutes.
-- Agents spread over :05, :10, :17, :20, :25, :35, :40, :50 kept it awake all day (about 6 hours a day, out on 29 Dec).
-- Line the frequent agents up on the quarter hours, so the database gets idle gaps to sleep in. Every agent keeps
-- running 24/7; the only change is the minute it starts (and A52/A18/A59 every 15 minutes instead of 5 or 10).
-- A schedule the owner already edited in Admin (anything other than the old default) is left as it is.
UPDATE agent_definitions SET schedule = v.new_schedule, updated_at = now()
FROM (VALUES
  ('A08', '40 */2 * * *', '45 */2 * * *'),
  ('A13', '10 * * * *', '0 * * * *'),
  ('A18', '*/10 * * * *', '*/15 * * * *'),
  ('A23', '50 * * * *', '45 * * * *'),
  ('A30', '5 */4 * * *', '0 */4 * * *'),
  ('A33', '25 * * * *', '30 * * * *'),
  ('A34', '35 * * * *', '30 * * * *'),
  ('A37', '5,20,35,50 * * * *', '0,15,30,45 * * * *'),
  ('A39', '20 * * * *', '15 * * * *'),
  ('A40', '20 * * * *', '15 * * * *'),
  ('A52', '*/5 * * * *', '*/15 * * * *'),
  ('A55', '17 * * * *', '15 * * * *'),
  ('A59', '*/10 * * * *', '*/15 * * * *'),
  ('A62', '40 * * * *', '45 * * * *')
) AS v(code, old_schedule, new_schedule)
WHERE agent_definitions.code = v.code AND agent_definitions.schedule = v.old_schedule;
