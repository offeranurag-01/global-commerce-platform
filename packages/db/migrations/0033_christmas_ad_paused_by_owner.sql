-- Owner 17 Dec 2026: Christmas campaign paused in Meta (05:08 UTC) until /christmas/gifts-under-50 shows real US gifts.
-- Mark it paused here too, without pausedByCap, so A39 never turns it back on by itself.
UPDATE campaigns SET status = 'paused', error = 'paused by owner 17 Dec: landing page had no US gifts under $50', updated_at = now()
 WHERE kind = 'meta_ads' AND platform_ids->>'campaign' = '120254890249860684' AND status IN ('active', 'approved');
