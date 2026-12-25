-- 24 Dec 2026: the owner asked for two reels a day on Facebook and Instagram, starting today: 1) creators for 1 January,
-- 2) affiliates, both with a voiceover. The videos are in apps/web/public/reels. 7 PM and 9 PM IST, clear of the 6 PM and 7:30 PM
-- photo posts. approved_at = scheduled_for so the 36-hour expiry starts at the post's own time. Reject in Admin -> Marketing to cancel.
-- No commission rate is stated (owner, 24 Dec). created_by 'service-reels' marks this series.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT p.platform, NULL, jsonb_build_object('title', r.title, 'page', r.page, 'campaign', r.campaign, 'videoUrl', r.video, 'text', r.body,
    'link', 'https://buysense.online' || r.page || '?utm_source=' || p.platform || '&utm_medium=social&utm_campaign=' || r.campaign),
  true, 'service-reels', 'approved', r.at::timestamptz, r.at::timestamptz
FROM (VALUES
('creators-open-call', '2026-12-24T13:30:00Z', $t$Creators, one Reel on 1 January$t$, '/', 'https://buysense.online/reels/2026-12-24-creators-1-january.mp4', $t$Creators! Ek Reel banao, aur 1 January ko humare saath post karo.

What selected creators get
• ₹250 by UPI for one approved Reel
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

Who can apply
• 1,000 to 5,000 Instagram followers
• 18 or over and living in India
• Public professional (creator or business) account

We send the script, you make a 20 to 40 second Reel in your own style, and we approve it before you post it as a collab with @buysense.online on 1 January. Label it as an ad, with the paid partnership label.

Apply by Monday 28 December, 6 PM IST. Email info@buysense.online with the subject "1 January Reel" and send your Instagram handle, follower count, city, and confirmation that you are 18 or over.

Up to 100 places. Applying does not guarantee a place, and only selected creators are paid. If our launch date moves, we will tell selected creators on 31 December.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$),
('affiliate-reel', '2026-12-24T15:30:00Z', $t$Become a BuySense affiliate$t$, '/affiliates', 'https://buysense.online/reels/2026-12-24-affiliates.mp4', $t$Doston ko achhi cheezein batate ho? Ab us par commission bhi kamao.

BuySense ke affiliate bano:
1. Join free
2. Choose a product and share your link
3. Earn a commission when someone buys through it

Terrariums, bonsai, vegetable powders and more. Your clicks, sales and payouts are in your own panel.

Join: buysense.online/affiliates

18 or over. No earnings are promised: a commission comes only from real sales of BuySense's own items. Tell people that your link is an affiliate link.

#affiliatemarketing #affiliateindia #workfromhomeindia #reelsindia #buysense$t$)
) AS r(campaign, at, title, page, video, body)
CROSS JOIN (VALUES ('facebook'), ('instagram')) AS p(platform);
