-- Owner decision 14 Dec 2026 (7:50 PM IST): social posts publish automatically, without approving each one.
-- Paid ads and email campaigns still need approval. Switch in Admin -> Marketing.
INSERT INTO system_settings (key, value) VALUES ('social_auto_publish', 'true'::jsonb)
  ON CONFLICT (key) DO UPDATE SET value = 'true'::jsonb, updated_at = now();
-- Drafting runs every 4 hours (one batch of products per day), so a missed morning run is caught the same day.
UPDATE agent_definitions SET schedule = '5 */4 * * *' WHERE code = 'A30';
