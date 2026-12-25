-- 25 Dec 2026: the owner changed the creator call (Rs 250 to 500 a Reel, 1,000 to 10,000 followers, Reels needed regularly,
-- creators invited to join as affiliates). Caption and picture from the creator thread
-- (/mnt/project-files/marketing/creators/open-call/v3-2026-12-25/), new picture name so no cached copy of the old one shows.
-- 1) The two 26 Dec posts (12:30 PM IST) still waiting get the new text and picture.
UPDATE social_posts SET content = content || jsonb_build_object('imageUrl', 'https://buysense.online/creators/open-call-v3-1080x1350.jpg', 'text', $t$Creators, post one Reel with us on 1 January.

BuySense opens to businesses on 1 January, and we are looking for up to 100 creators in India to help tell people about it.

What selected creators get
• ₹250 to ₹500 by UPI for one approved Reel. We agree the amount with you before you record.
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

More Reels after this
• We expect to need Reels regularly. Each one is agreed separately, so applying now does not guarantee future work.

Earn as an affiliate too
• You can also join our free affiliate programme and share your own link: https://buysense.online/account/signup?as=affiliate&utm_source=facebook&utm_medium=social&utm_campaign=creators-open-call&utm_content=affiliate
• It is optional and separate from the Reel payment. Affiliate posts must also be labelled as ads.

Who can apply
• 1,000 to 10,000 Instagram followers
• 18 or over and living in India
• Public professional (creator or business) account

What you do
• Make a 20 to 40 second Reel from the script we send, in your own style.
• Send us the video by 30 December, 6 PM IST. We approve each one before it is posted.
• Post the approved Reel on 1 January as a collab with @buysense.online.
• Label it clearly as an ad, with Instagram's paid partnership label.

How to apply
Email info@buysense.online by Monday 28 December, 6 PM IST. Use the subject "1 January Reel" and send your Instagram handle, follower count, city, your rate for the Reel, and confirmation that you are 18 or over.

We reply to selected creators by 29 December. Applying does not guarantee a place, and only selected creators are paid. If our launch date moves, we will tell selected creators on 31 December. Full rules come with the script.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$, 'version', 'v3-2026-12-25')
 WHERE platform='facebook' AND status='approved' AND content->>'campaign'='creators-open-call';
UPDATE social_posts SET content = content || jsonb_build_object('imageUrl', 'https://buysense.online/creators/open-call-v3-1080x1350.jpg', 'text', $t$Creators, post one Reel with us on 1 January.

BuySense opens to businesses on 1 January, and we are looking for up to 100 creators in India to help tell people about it.

What selected creators get
• ₹250 to ₹500 by UPI for one approved Reel. We agree the amount with you before you record.
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

More Reels after this
• We expect to need Reels regularly. Each one is agreed separately, so applying now does not guarantee future work.

Earn as an affiliate too
• You can also join our free affiliate programme and share your own link: buysense.online/account/signup?as=affiliate
• It is optional and separate from the Reel payment. Affiliate posts must also be labelled as ads.

Who can apply
• 1,000 to 10,000 Instagram followers
• 18 or over and living in India
• Public professional (creator or business) account

What you do
• Make a 20 to 40 second Reel from the script we send, in your own style.
• Send us the video by 30 December, 6 PM IST. We approve each one before it is posted.
• Post the approved Reel on 1 January as a collab with @buysense.online.
• Label it clearly as an ad, with Instagram's paid partnership label.

How to apply
Email info@buysense.online by Monday 28 December, 6 PM IST. Use the subject "1 January Reel" and send your Instagram handle, follower count, city, your rate for the Reel, and confirmation that you are 18 or over.

We reply to selected creators by 29 December. Applying does not guarantee a place, and only selected creators are paid. If our launch date moves, we will tell selected creators on 31 December. Full rules come with the script.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$, 'version', 'v3-2026-12-25')
 WHERE platform='instagram' AND status='approved' AND content->>'campaign'='creators-open-call';
-- 2) The new version once today, 3 PM IST (09:30 UTC), clear of the 12:30 PM plant post and the 5 PM reel. If this goes live after
-- 3 PM it posts on A33's next run. Not added at all once 26 Dec has begun in India, since the 26 Dec post then carries it.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT r.platform, NULL, jsonb_build_object('title', 'Creators, post one Reel with us on 1 January', 'page', '/', 'campaign', 'creators-open-call',
  'imageUrl', 'https://buysense.online/creators/open-call-v3-1080x1350.jpg', 'link', r.link, 'text', r.body, 'version', 'v3-2026-12-25'),
  true, 'creators', 'approved', greatest(now(), '2026-12-25T09:30:00Z'::timestamptz), greatest(now(), '2026-12-25T09:30:00Z'::timestamptz)
FROM (VALUES
('facebook', $t$https://buysense.online/?utm_source=facebook&utm_medium=social&utm_campaign=creators-open-call$t$, $t$Creators, post one Reel with us on 1 January.

BuySense opens to businesses on 1 January, and we are looking for up to 100 creators in India to help tell people about it.

What selected creators get
• ₹250 to ₹500 by UPI for one approved Reel. We agree the amount with you before you record.
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

More Reels after this
• We expect to need Reels regularly. Each one is agreed separately, so applying now does not guarantee future work.

Earn as an affiliate too
• You can also join our free affiliate programme and share your own link: https://buysense.online/account/signup?as=affiliate&utm_source=facebook&utm_medium=social&utm_campaign=creators-open-call&utm_content=affiliate
• It is optional and separate from the Reel payment. Affiliate posts must also be labelled as ads.

Who can apply
• 1,000 to 10,000 Instagram followers
• 18 or over and living in India
• Public professional (creator or business) account

What you do
• Make a 20 to 40 second Reel from the script we send, in your own style.
• Send us the video by 30 December, 6 PM IST. We approve each one before it is posted.
• Post the approved Reel on 1 January as a collab with @buysense.online.
• Label it clearly as an ad, with Instagram's paid partnership label.

How to apply
Email info@buysense.online by Monday 28 December, 6 PM IST. Use the subject "1 January Reel" and send your Instagram handle, follower count, city, your rate for the Reel, and confirmation that you are 18 or over.

We reply to selected creators by 29 December. Applying does not guarantee a place, and only selected creators are paid. If our launch date moves, we will tell selected creators on 31 December. Full rules come with the script.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$),
('instagram', $t$https://buysense.online/?utm_source=instagram&utm_medium=social&utm_campaign=creators-open-call$t$, $t$Creators, post one Reel with us on 1 January.

BuySense opens to businesses on 1 January, and we are looking for up to 100 creators in India to help tell people about it.

What selected creators get
• ₹250 to ₹500 by UPI for one approved Reel. We agree the amount with you before you record.
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

More Reels after this
• We expect to need Reels regularly. Each one is agreed separately, so applying now does not guarantee future work.

Earn as an affiliate too
• You can also join our free affiliate programme and share your own link: buysense.online/account/signup?as=affiliate
• It is optional and separate from the Reel payment. Affiliate posts must also be labelled as ads.

Who can apply
• 1,000 to 10,000 Instagram followers
• 18 or over and living in India
• Public professional (creator or business) account

What you do
• Make a 20 to 40 second Reel from the script we send, in your own style.
• Send us the video by 30 December, 6 PM IST. We approve each one before it is posted.
• Post the approved Reel on 1 January as a collab with @buysense.online.
• Label it clearly as an ad, with Instagram's paid partnership label.

How to apply
Email info@buysense.online by Monday 28 December, 6 PM IST. Use the subject "1 January Reel" and send your Instagram handle, follower count, city, your rate for the Reel, and confirmation that you are 18 or over.

We reply to selected creators by 29 December. Applying does not guarantee a place, and only selected creators are paid. If our launch date moves, we will tell selected creators on 31 December. Full rules come with the script.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$)
) AS r(platform, link, body)
WHERE now() < '2026-12-25T18:30:00Z'::timestamptz;
