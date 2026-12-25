-- 25 Dec 2026: the owner changed the creator terms (Rs 250 to 500 a Reel agreed before recording, 1,000 to 10,000 followers).
-- Migration 0110 updated the caption of the waiting 27 Dec last-call reel, but its video still showed the old terms.
-- New video under a new name, and a last-day caption with the terms in force. Same time (27 Dec, 5 PM IST), nothing added.
UPDATE social_posts SET content = (content - 'imageUrl') || jsonb_build_object('videoUrl', 'https://buysense.online/reels/2026-12-27-lastcall-v2.mp4', 'text', $t$Creators, kal aakhri din hai!

Post one Reel with us on 1 January.
• Selected creators get ₹250 to ₹500 by UPI for one approved Reel. We agree the amount with you before you record.
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

Who can apply: 1,000 to 10,000 Instagram followers, 18 or over, living in India, public creator or business account.

Email info@buysense.online by Monday 28 December, 6 PM IST. Subject: "1 January Reel". Send your Instagram handle, follower count, city, your rate for the Reel, and confirmation that you are 18 or over.

We send the script and approve each Reel before it is posted. Label it as an ad, with the paid partnership label. Up to 100 places; applying does not guarantee a place. If our launch date moves, we will tell selected creators on 31 December.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$, 'version', 'v3-2026-12-25')
 WHERE status='approved' AND content->>'videoUrl' = 'https://buysense.online/reels/2026-12-27-lastcall.mp4';
