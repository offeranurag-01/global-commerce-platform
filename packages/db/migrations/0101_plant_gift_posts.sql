-- Owner 24 Dec 2026, 3:22 PM IST (via the plants thread and the coordinator): promote the studio's terrariums, bonsai and
-- succulents as gifts for any occasion, in India and abroad. An exception to the no-product-posts rule for plant gifts only.
-- Texts and the studio's own photos from /mnt/project-files/marketing/plant-gifts/fb-ig-posts.md, word for word. Links go to
-- /our-products only (never the studio shop or its prices). 12:30 PM IST (07:00 UTC) on 25, 29, 30 Dec and 4 Jan, clear of the
-- campaign posts and the 1 Jan launch, inside A33's 3 a day. approved_at = scheduled_for so the 36-hour expiry starts at the
-- post's own time. Reject one in Admin -> Marketing to cancel it.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT r.platform, NULL, jsonb_build_object('title', r.title, 'page', '/our-products', 'campaign', r.campaign, 'imageUrl', r.image, 'link', r.link, 'text', r.body),
  true, 'plant-gifts', 'approved', r.at::timestamptz, r.at::timestamptz
FROM (VALUES
('facebook', 'plant-gifts', '2026-12-25T07:00:00Z', $t$Looking for a gift that is still alive and growing a year later? 🌿$t$, $t$https://buysense.online/our-products?utm_source=facebook&utm_medium=social&utm_campaign=plant-gifts$t$, 'https://static.metricool.com/planner/202612/7314942-file-15892475746786031154.jpeg', $t$Looking for a gift that is still alive and growing a year later? 🌿
Our handcrafted terrariums, bonsai and succulents are made by a small studio in Lucknow. Each one is a live plant in glass or ceramic, so it suits almost any occasion: birthdays and anniversaries, weddings and housewarmings, thank-you gifts, and desk plants for a new job.
See all 19 pieces and order: buysense.online/our-products
We deliver across India. Sending a gift abroad? Ask us about your country first, because live plants need the right import papers.
#giftideas #bonsai #terrarium #plantgifts #handmadeinindia$t$),
('instagram', 'plant-gifts', '2026-12-25T07:00:00Z', $t$Looking for a gift that is still alive and growing a year later? 🌿$t$, $t$https://buysense.online/our-products?utm_source=instagram&utm_medium=social&utm_campaign=plant-gifts$t$, 'https://static.metricool.com/planner/202612/7314942-file-15892475746786031154.jpeg', $t$Looking for a gift that is still alive and growing a year later? 🌿
Our handcrafted terrariums, bonsai and succulents are made by a small studio in Lucknow. Each one is a live plant in glass or ceramic, so it suits almost any occasion: birthdays and anniversaries, weddings and housewarmings, thank-you gifts, and desk plants for a new job.
See all 19 pieces and order: buysense.online/our-products
We deliver across India. Sending a gift abroad? Ask us about your country first, because live plants need the right import papers.
#giftideas #bonsai #terrarium #plantgifts #handmadeinindia$t$),
('facebook', 'c59-corporate-gifting', '2026-12-29T07:00:00Z', $t$Planning gifts for clients, staff or partners in 2027? A live desk plant stays on the tabl$t$, $t$https://buysense.online/our-products?utm_source=facebook&utm_medium=social&utm_campaign=c59-corporate-gifting$t$, 'https://static.metricool.com/planner/202612/7314942-file-15252583356716506426.jpeg', $t$Planning gifts for clients, staff or partners in 2027? A live desk plant stays on the table long after the sweets are gone.
Handcrafted bonsai, terrariums and succulents for client gifts, welcome kits, work anniversaries, team awards and events. Bulk gift enquiries welcome: tell us the occasion, number of pieces, budget per piece and delivery city.
buysense.online/our-products
Delivery across India. For offices abroad, ask us about your country first.
#corporategifts #employeegifts #bonsai #plantgifts$t$),
('instagram', 'c59-corporate-gifting', '2026-12-29T07:00:00Z', $t$Planning gifts for clients, staff or partners in 2027? A live desk plant stays on the tabl$t$, $t$https://buysense.online/our-products?utm_source=instagram&utm_medium=social&utm_campaign=c59-corporate-gifting$t$, 'https://static.metricool.com/planner/202612/7314942-file-15252583356716506426.jpeg', $t$Planning gifts for clients, staff or partners in 2027? A live desk plant stays on the table long after the sweets are gone.
Handcrafted bonsai, terrariums and succulents for client gifts, welcome kits, work anniversaries, team awards and events. Bulk gift enquiries welcome: tell us the occasion, number of pieces, budget per piece and delivery city.
buysense.online/our-products
Delivery across India. For offices abroad, ask us about your country first.
#corporategifts #employeegifts #bonsai #plantgifts$t$),
('facebook', 'plant-gifts', '2026-12-30T07:00:00Z', $t$Going to a wedding, a griha pravesh or a birthday in January? Instead of another box of sw$t$, $t$https://buysense.online/our-products?utm_source=facebook&utm_medium=social&utm_campaign=plant-gifts$t$, 'https://static.metricool.com/planner/202612/7314942-file-6827702614937399238.jpeg', $t$Going to a wedding, a griha pravesh or a birthday in January? Instead of another box of sweets, take a small living landscape, handcrafted in Lucknow from live plants in glass and ceramic.
Wedding and engagement gifts, housewarming gifts, birthday gifts, and return gifts for functions (ask us for larger numbers).
buysense.online/our-products
Delivery across India. Sending to family abroad? Ask us about your country first.
#weddinggifts #housewarming #giftideas #terrarium$t$),
('instagram', 'plant-gifts', '2026-12-30T07:00:00Z', $t$Going to a wedding, a griha pravesh or a birthday in January? Instead of another box of sw$t$, $t$https://buysense.online/our-products?utm_source=instagram&utm_medium=social&utm_campaign=plant-gifts$t$, 'https://static.metricool.com/planner/202612/7314942-file-6827702614937399238.jpeg', $t$Going to a wedding, a griha pravesh or a birthday in January? Instead of another box of sweets, take a small living landscape, handcrafted in Lucknow from live plants in glass and ceramic.
Wedding and engagement gifts, housewarming gifts, birthday gifts, and return gifts for functions (ask us for larger numbers).
buysense.online/our-products
Delivery across India. Sending to family abroad? Ask us about your country first.
#weddinggifts #housewarming #giftideas #terrarium$t$),
('facebook', 'plant-gifts', '2027-01-04T07:00:00Z', $t$Gift dates coming up: Republic Day events, Valentine's Day, Women's Day and Holi, plus eve$t$, $t$https://buysense.online/our-products?utm_source=facebook&utm_medium=social&utm_campaign=plant-gifts$t$, 'https://static.metricool.com/planner/202612/7314942-file-671836727082496481.jpeg', $t$Gift dates coming up: Republic Day events, Valentine's Day, Women's Day and Holi, plus every birthday in between.
Handcrafted bonsai, terrariums and succulents: live plants made by a small studio in Lucknow, for one person or a whole team. Ordering for an office or event? Tell us how many pieces, your budget per piece, the date and the delivery city.
buysense.online/our-products
Delivery across India. Abroad: ask us about your country first.
#giftideas #valentinesgift #womensday #bonsai$t$),
('instagram', 'plant-gifts', '2027-01-04T07:00:00Z', $t$Gift dates coming up: Republic Day events, Valentine's Day, Women's Day and Holi, plus eve$t$, $t$https://buysense.online/our-products?utm_source=instagram&utm_medium=social&utm_campaign=plant-gifts$t$, 'https://static.metricool.com/planner/202612/7314942-file-671836727082496481.jpeg', $t$Gift dates coming up: Republic Day events, Valentine's Day, Women's Day and Holi, plus every birthday in between.
Handcrafted bonsai, terrariums and succulents: live plants made by a small studio in Lucknow, for one person or a whole team. Ordering for an office or event? Tell us how many pieces, your budget per piece, the date and the delivery city.
buysense.online/our-products
Delivery across India. Abroad: ask us about your country first.
#giftideas #valentinesgift #womensday #bonsai$t$)
) AS r(platform, campaign, at, title, link, image, body);
