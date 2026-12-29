-- Owner, 29 Dec 2026, 6:29 PM IST, "start": affiliate recruiting posts on our own Facebook and Instagram pages (D21).
-- Four photo posts, new text and picture each time, no commission rate and no earnings promise. None on 1 January (creators post that day).
-- Reject one in Admin -> Marketing to cancel it.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT p.platform, NULL, jsonb_build_object('title', r.title, 'page', '/affiliates', 'campaign', 'affiliate-recruit',
    'imageUrl', 'https://buysense.online/ads/' || r.image, 'text', r.body,
    'link', 'https://buysense.online/affiliates?utm_source=' || p.platform || '&utm_medium=social&utm_campaign=affiliate-recruit'),
  true, 'affiliate-recruit', 'approved', r.at::timestamptz, r.at::timestamptz
FROM (VALUES
('2026-12-31T08:00:00Z', 'affiliate-01-where-did-you-get-it.jpg', $t$Where did you get that?$t$, $t$Friends keep asking where you bought something?

Next time, send them your own link. Join BuySense affiliates free, choose an item you like, and share it. When someone buys through your link, you get a commission.

No fee, no target. We promise no earnings: you earn only when someone buys.

#affiliatemarketing #giftideas #smallbusiness$t$),
('2027-01-02T13:45:00Z', 'affiliate-04-first-hundred.jpg', $t$We are looking for our first 100$t$, $t$One hundred empty places. One of them could be yours.

We are starting our affiliate programme and looking for the first 100 people. They can get better terms for 90 days. You see your terms as soon as you join, before you share anything.

Students, bloggers, page owners, plant lovers: all welcome, if you are 18 or older. Joining is free, and you earn only on real sales.

#affiliates #affiliatemarketing #newyear2027$t$),
('2027-01-03T08:00:00Z', 'affiliate-02-no-camera.jpg', $t$One link is enough$t$, $t$Camera shy? That is fine.

You can be a BuySense affiliate without making a single video. Copy your link and send it to someone who is already looking for a gift or something for the home.

Tell them it is an affiliate link, and only send it to people who want it. You earn only when someone buys.

#affiliatemarketing #nocamera #workfromanywhere$t$),
('2027-01-05T08:00:00Z', 'affiliate-05-your-panel.jpg', $t$You see what your link did$t$, $t$Shared a link and then heard nothing? Not here.

Your BuySense affiliate page shows the visits from your link, the sales credited to you, what is due and what has been paid. Our founder approves each payout.

Free to join. You earn only on real sales, and we promise no earnings.

#affiliatemarketing #creators #transparency$t$)
) AS r(at, image, title, body)
CROSS JOIN (VALUES ('facebook'), ('instagram')) AS p(platform)
WHERE NOT EXISTS (SELECT 1 FROM social_posts s WHERE s.created_by = 'affiliate-recruit' AND s.platform = p.platform AND s.scheduled_for = r.at::timestamptz);
