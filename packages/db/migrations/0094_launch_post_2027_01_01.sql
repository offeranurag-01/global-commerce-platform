-- 24 Dec 2026: the owner approved the 1 January launch ("100 requirements"); the launch thread wrote the post and picture
-- (/mnt/project-files/launch-2027-01-01/). A33 publishes it to the Facebook Page and Instagram at its first run at or after
-- 1 Jan 2027 05:00 UTC (10:30 AM IST); A33 runs at :30 past each hour, so it goes out at about 05:30 UTC (11:00 AM IST).
-- Cancel it before then in Admin → Marketing (reject) if plans change.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT p.platform, NULL, jsonb_build_object(
  'title', 'Tell us one thing your business needs to buy',
  'page', '/rfq/new',
  'launch', 'launch-100',
  'imageUrl', 'https://buysense.online/launch/launch-100-1080x1350.jpg',
  'link', 'https://buysense.online/rfq/new?utm_source=' || p.platform || '&utm_medium=social&utm_campaign=launch-100',
  'text', $t$What is the one thing your business needs to buy this month?

Tell us. We'll search for suppliers, free.

Today we're opening BuySense to businesses everywhere with a simple goal: the first 100 requirements.

1. Post what you need, how many, and your email.
2. Confirm your email. We start searching right away.
3. Within 24–48 hours we send you what we've found. Quotes follow as suppliers reply, and you decide.

Rice or roofing steel, packaging or software, any lawful trade. No fee and no obligation.

Post your requirement: $t$ || 'https://buysense.online/rfq/new?utm_source=' || p.platform || '&utm_medium=social&utm_campaign=launch-100' || $t$

Do you supply something? Register free, and we'll email you requests that match your trade: $t$ || 'https://buysense.online/supplier?utm_source=' || p.platform || '&utm_medium=social&utm_campaign=launch-100'),
  false, 'launch', 'approved', '2027-01-01T05:00:00Z'::timestamptz, '2027-01-01T05:00:00Z'::timestamptz
FROM (VALUES ('facebook'), ('instagram')) AS p(platform);
