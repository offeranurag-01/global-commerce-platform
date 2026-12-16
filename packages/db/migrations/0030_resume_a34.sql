-- Owner 16 Dec 2026: "All agents should work 24/7. No sleep for anyone without asking me."
-- A34 Pinterest was paused at a thread's request, not the owner's. It runs again hourly; while Pinterest write access
-- is missing it keeps pins queued and records an owner action instead of failing them.
UPDATE agent_definitions SET paused = false, state = 'idle', updated_at = now() WHERE code = 'A34' AND paused;
