-- 16 Dec 2026: the owner approved the Christmas US ad at ~04:03 UTC. With the new Meta token, A39 created the
-- campaign and ad set (both PAUSED) but the creative step failed, and the old code marked it failed without
-- keeping the IDs. Put the owner's approval back and give A39 the objects Meta already has, so the next run
-- finishes the creative and the ad instead of creating a duplicate campaign.
UPDATE campaigns
   SET status = 'approved', error = NULL,
       platform_ids = platform_ids || '{"campaign":"120254890249860684","adset":"120254890249950684"}'::jsonb
 WHERE kind = 'meta_ads' AND status = 'failed' AND payload->>'christmas' = 'true'
   AND approved_at >= '2026-12-16' AND error LIKE 'Meta 400: Invalid parameter%';
