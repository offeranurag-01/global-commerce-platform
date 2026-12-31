-- 29 Dec 2026 (coordinator: the free purchasing assistant link in one Facebook post a day; texts by the traffic thread,
-- marketing/assistant-link/fb-assistant-line-30dec-5jan.md). One paragraph goes in just before the hashtag line of ONE waiting
-- Facebook post a day, 30 Dec to 5 Jan (1 Jan is already the assistant reel). Instagram rows and posts already sent stay as they are.
UPDATE social_posts s SET content = jsonb_set(s.content, '{text}',
    to_jsonb(regexp_replace(s.content->>'text', E'\n\n(#[^\n]*)$', E'\n\n' || v.para || E'\n\n\\1')))
FROM (VALUES
('reel-digital', '2026-12-30T15:30:00Z', $t$Not sure how to describe it? Write the product or service you need in your own words, and our free purchasing assistant turns it into a clear request and asks for what is missing: https://buysense.online/business/assistant?utm_source=facebook&utm_medium=social&utm_campaign=assistant-fb$t$),
('jan-requirements', '2026-12-31T15:30:00Z', $t$Easier to just write the list down? Any product or service: our free purchasing assistant turns your own words into a clear request and asks for what is missing: https://buysense.online/business/assistant?utm_source=facebook&utm_medium=social&utm_campaign=assistant-fb$t$),
('c19-find-my-manufacturer', '2027-01-02T15:30:00Z', $t$Not sure how to describe the product or service? Write it in your own words, and our free purchasing assistant turns it into a clear request: https://buysense.online/business/assistant?utm_source=facebook&utm_medium=social&utm_campaign=assistant-fb$t$),
('reel-service-providers', '2027-01-03T15:30:00Z', $t$Need to buy a service yourself? Write it in your own words, and our free purchasing assistant turns it into a clear request: https://buysense.online/business/assistant?utm_source=facebook&utm_medium=social&utm_campaign=assistant-fb$t$),
('c16-name-your-price', '2027-01-04T11:30:00Z', $t$Not sure how to write the request? Any product or service: our free purchasing assistant turns your own words into a clear request and asks for what is missing: https://buysense.online/business/assistant?utm_source=facebook&utm_medium=social&utm_campaign=assistant-fb$t$),
('c48-emergency-supplier', '2027-01-05T15:30:00Z', $t$In a hurry? Write the product or service you need in your own words, and our free purchasing assistant turns it into a clear request: https://buysense.online/business/assistant?utm_source=facebook&utm_medium=social&utm_campaign=assistant-fb$t$)
) AS v(campaign, at, para)
WHERE s.platform = 'facebook' AND s.status = 'approved' AND s.content->>'campaign' = v.campaign AND s.scheduled_for = v.at::timestamptz
  AND s.content->>'text' ~ E'\n\n#[^\n]*$' AND s.content->>'text' NOT LIKE '%utm_campaign=assistant-fb%';
