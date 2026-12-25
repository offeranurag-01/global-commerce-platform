-- 24 Dec 2026: the owner asked for the creator open call on Facebook and Instagram ("for creators post on instagram and
-- facebook linkedin all"; LinkedIn is done by the traffic thread). Caption and picture from the creator thread
-- (/mnt/project-files/marketing/creators/open-call/). Today 6 PM IST (12:30 UTC, clear of the 7:30 PM campaign post) and once
-- more on 26 Dec at 12:30 PM IST (07:00 UTC). Applications close 28 Dec, 6 PM IST. Reject in Admin -> Marketing to cancel.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT r.platform, NULL, jsonb_build_object('title', 'Creators, post one Reel with us on 1 January', 'page', '/', 'campaign', 'creators-open-call',
  'imageUrl', 'https://buysense.online/creators/open-call-1080x1350.jpg', 'link', r.link, 'text', $t$Creators, post one Reel with us on 1 January.

BuySense opens to businesses on 1 January, and we are looking for up to 100 creators in India to help tell people about it.

What selected creators get
• ₹250 by UPI for one approved Reel
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

Who can apply
• 1,000 to 5,000 Instagram followers
• 18 or over and living in India
• Public professional (creator or business) account

What you do
• Make a 20 to 40 second Reel from the script we send, in your own style.
• Send us the video by 30 December, 6 PM IST. We approve each one before it is posted.
• Post the approved Reel on 1 January as a collab with @buysense.online.
• Label it clearly as an ad, with Instagram's paid partnership label.

How to apply
Email info@buysense.online by Monday 28 December, 6 PM IST. Use the subject "1 January Reel" and send your Instagram handle, follower count, city, and confirmation that you are 18 or over.

We reply to selected creators by 29 December. Applying does not guarantee a place, and only selected creators are paid. If our launch date moves, we will tell selected creators on 31 December. Full rules come with the script.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$),
  true, 'creators', 'approved', r.at::timestamptz, r.at::timestamptz
FROM (VALUES
('facebook', '2026-12-24T12:30:00Z', $t$https://buysense.online/?utm_source=facebook&utm_medium=social&utm_campaign=creators-open-call$t$),
('instagram', '2026-12-24T12:30:00Z', $t$https://buysense.online/?utm_source=instagram&utm_medium=social&utm_campaign=creators-open-call$t$),
('facebook', '2026-12-26T07:00:00Z', $t$https://buysense.online/?utm_source=facebook&utm_medium=social&utm_campaign=creators-open-call$t$),
('instagram', '2026-12-26T07:00:00Z', $t$https://buysense.online/?utm_source=instagram&utm_medium=social&utm_campaign=creators-open-call$t$)
) AS r(platform, at, link);
