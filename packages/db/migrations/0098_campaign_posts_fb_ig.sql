-- 24 Dec 2026: the campaign-register thread scheduled 8 LinkedIn posts for 24-31 Dec and asked for the same 8 topics on
-- Facebook and Instagram, one a day inside the normal daily cap (A33: 3 per platform per day; A30's business posts come every
-- 46 h, so this stays inside it). Texts are the LinkedIn texts from /mnt/project-files/campaigns/linkedin-posts-first-eight.md
-- with utm_source set to the platform. Business posts only, no price, delivery or match promises. 1 Jan is left to the launch post.
-- approved_at = scheduled_for so the 36-hour expiry starts at the post's own time. Reject one in Admin -> Marketing to cancel it.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT r.platform, NULL, jsonb_build_object('title', r.title, 'page', split_part(substring(r.link from 'buysense.online(/[^?]*)'), '?', 1), 'campaign', r.campaign, 'imageUrl', r.image, 'link', r.link, 'text', r.body),
  false, 'campaign-register', 'approved', r.at::timestamptz, r.at::timestamptz
FROM (VALUES
('facebook', 'c01-beat-my-quotation', '2026-12-24T14:00:00Z', $t$Already have a supplier quotation?$t$, $t$https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c01-beat-my-quotation$t$, 'https://buysense.online/ads/buyer-1080.png', $t$Already have a supplier quotation?

Before you sign it, let us look for a competitive alternative.

Send us the item, the quantity, the price you were quoted and where it must be delivered. We start searching right away and send you what we've found within 24–48 hours. Supplier quotes follow as they reply, and you compare the full delivered cost: price, freight, duty, payment terms, lead time and warranty.

We can't promise a lower price. Sometimes the answer is that your quote is already fair, and that is worth knowing too.

Free for buyers, in any trade: https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c01-beat-my-quotation

#procurement #sourcing #purchasing$t$),
('instagram', 'c01-beat-my-quotation', '2026-12-24T14:00:00Z', $t$Already have a supplier quotation?$t$, $t$https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c01-beat-my-quotation$t$, 'https://buysense.online/ads/buyer-1080.png', $t$Already have a supplier quotation?

Before you sign it, let us look for a competitive alternative.

Send us the item, the quantity, the price you were quoted and where it must be delivered. We start searching right away and send you what we've found within 24–48 hours. Supplier quotes follow as they reply, and you compare the full delivered cost: price, freight, duty, payment terms, lead time and warranty.

We can't promise a lower price. Sometimes the answer is that your quote is already fair, and that is worth knowing too.

Free for buyers, in any trade: https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c01-beat-my-quotation

#procurement #sourcing #purchasing$t$),
('facebook', 'c48-emergency-supplier', '2026-12-25T05:00:00Z', $t$Supplier late, out of stock or gone quiet?$t$, $t$https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c48-emergency-supplier$t$, 'https://buysense.online/ads/buyer-1080.png', $t$Supplier late, out of stock or gone quiet?

Tell us what you were waiting for: the specification, the quantity, the delivery place and the date you really need it.

We start looking for alternative suppliers right away and send you what we've found within 24–48 hours. Quotes follow as suppliers reply.

We won't promise a delivery date a supplier hasn't confirmed, and you decide who to buy from.

Post it free: https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c48-emergency-supplier

#supplychain #procurement #manufacturing$t$),
('instagram', 'c48-emergency-supplier', '2026-12-25T05:00:00Z', $t$Supplier late, out of stock or gone quiet?$t$, $t$https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c48-emergency-supplier$t$, 'https://buysense.online/ads/buyer-1080.png', $t$Supplier late, out of stock or gone quiet?

Tell us what you were waiting for: the specification, the quantity, the delivery place and the date you really need it.

We start looking for alternative suppliers right away and send you what we've found within 24–48 hours. Quotes follow as suppliers reply.

We won't promise a delivery date a supplier hasn't confirmed, and you decide who to buy from.

Post it free: https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c48-emergency-supplier

#supplychain #procurement #manufacturing$t$),
('facebook', 'c23-unused-capacity', '2026-12-26T14:00:00Z', $t$Is part of your factory standing idle?$t$, $t$https://buysense.online/supplier?utm_source=facebook&utm_medium=social&utm_campaign=c23-unused-capacity$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Is part of your factory standing idle?

If you have free machine hours or a line that isn't full, register it. Tell us:
• what you can make
• your minimum order
• your usual lead time
• the countries you can ship to

When a buyer's request matches your trade, we email it to you and you can quote. Registering and quoting are free. We can't promise orders, but buyers can only find capacity they know about.

Register: https://buysense.online/supplier?utm_source=facebook&utm_medium=social&utm_campaign=c23-unused-capacity

#contractmanufacturing #manufacturing #factory$t$),
('instagram', 'c23-unused-capacity', '2026-12-26T14:00:00Z', $t$Is part of your factory standing idle?$t$, $t$https://buysense.online/supplier?utm_source=instagram&utm_medium=social&utm_campaign=c23-unused-capacity$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Is part of your factory standing idle?

If you have free machine hours or a line that isn't full, register it. Tell us:
• what you can make
• your minimum order
• your usual lead time
• the countries you can ship to

When a buyer's request matches your trade, we email it to you and you can quote. Registering and quoting are free. We can't promise orders, but buyers can only find capacity they know about.

Register: https://buysense.online/supplier?utm_source=instagram&utm_medium=social&utm_campaign=c23-unused-capacity

#contractmanufacturing #manufacturing #factory$t$),
('facebook', 'c16-name-your-price', '2026-12-27T14:00:00Z', $t$What price would make you buy?$t$, $t$https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c16-name-your-price$t$, 'https://buysense.online/ads/buyer-1080.png', $t$What price would make you buy?

On BuySense you can post what you need with the most you'd pay per unit. We then look for suppliers who might be able to meet it.

Three things make a target price useful:
• the exact specification
• a realistic quantity
• the delivery country

We can't promise that a supplier will accept your price. If nobody can meet it, you'll know that before you spend weeks asking.

Post your requirement and target price, free: https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c16-name-your-price

#procurement #purchasing #B2B$t$),
('instagram', 'c16-name-your-price', '2026-12-27T14:00:00Z', $t$What price would make you buy?$t$, $t$https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c16-name-your-price$t$, 'https://buysense.online/ads/buyer-1080.png', $t$What price would make you buy?

On BuySense you can post what you need with the most you'd pay per unit. We then look for suppliers who might be able to meet it.

Three things make a target price useful:
• the exact specification
• a realistic quantity
• the delivery country

We can't promise that a supplier will accept your price. If nobody can meet it, you'll know that before you spend weeks asking.

Post your requirement and target price, free: https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c16-name-your-price

#procurement #purchasing #B2B$t$),
('facebook', 'c25-distributor-wanted', '2026-12-28T14:00:00Z', $t$Manufacturers: in which country do you need a distributor?$t$, $t$https://buysense.online/supplier?utm_source=facebook&utm_medium=social&utm_campaign=c25-distributor-wanted$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Manufacturers: in which country do you need a distributor?

Register free and write in your company description which markets you want to enter and what kind of partner you're looking for. We use that when we research importers, wholesalers and regional distributors.

Are you a distributor looking for a new line? Email info@buysense.online with your country, your trade and the products you'd like to carry.

An introduction isn't an appointment. Both sides check each other and agree their own terms.

Manufacturers register here: https://buysense.online/supplier?utm_source=facebook&utm_medium=social&utm_campaign=c25-distributor-wanted

#distribution #export #wholesale$t$),
('instagram', 'c25-distributor-wanted', '2026-12-28T14:00:00Z', $t$Manufacturers: in which country do you need a distributor?$t$, $t$https://buysense.online/supplier?utm_source=instagram&utm_medium=social&utm_campaign=c25-distributor-wanted$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Manufacturers: in which country do you need a distributor?

Register free and write in your company description which markets you want to enter and what kind of partner you're looking for. We use that when we research importers, wholesalers and regional distributors.

Are you a distributor looking for a new line? Email info@buysense.online with your country, your trade and the products you'd like to carry.

An introduction isn't an appointment. Both sides check each other and agree their own terms.

Manufacturers register here: https://buysense.online/supplier?utm_source=instagram&utm_medium=social&utm_campaign=c25-distributor-wanted

#distribution #export #wholesale$t$),
('facebook', 'c19-find-my-manufacturer', '2026-12-29T10:30:00Z', $t$You know what you want made. You just don't know who makes it.$t$, $t$https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c19-find-my-manufacturer$t$, 'https://buysense.online/ads/buyer-1080.png', $t$You know what you want made. You just don't know who makes it.

Describe the product: material, size, finish, quantity and where it should be delivered. If you have photos or drawings, reply to our confirmation email with them.

We look for manufacturers who can produce it and send you what we've found within 24–48 hours. Quotes follow as factories reply.

Please send only designs you own or are allowed to use.

Start here, free: https://buysense.online/rfq/new?utm_source=facebook&utm_medium=social&utm_campaign=c19-find-my-manufacturer

#manufacturing #productdevelopment #sourcing$t$),
('instagram', 'c19-find-my-manufacturer', '2026-12-29T10:30:00Z', $t$You know what you want made. You just don't know who makes it.$t$, $t$https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c19-find-my-manufacturer$t$, 'https://buysense.online/ads/buyer-1080.png', $t$You know what you want made. You just don't know who makes it.

Describe the product: material, size, finish, quantity and where it should be delivered. If you have photos or drawings, reply to our confirmation email with them.

We look for manufacturers who can produce it and send you what we've found within 24–48 hours. Quotes follow as factories reply.

Please send only designs you own or are allowed to use.

Start here, free: https://buysense.online/rfq/new?utm_source=instagram&utm_medium=social&utm_campaign=c19-find-my-manufacturer

#manufacturing #productdevelopment #sourcing$t$),
('facebook', 'c04-find-buyers', '2026-12-30T10:30:00Z', $t$Good product, not enough buyers?$t$, $t$https://buysense.online/supplier?utm_source=facebook&utm_medium=social&utm_campaign=c04-find-buyers$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Good product, not enough buyers?

Manufacturers, exporters, wholesalers, farmers and producers can register free on BuySense. Tell us what you sell, your minimum order and the countries you can ship to.

Within 48 hours we email you the buyer requests and likely buyers we find for what you sell. If nothing matches yet, we'll tell you that too.

No promised sales, and no joining fee.

Register: https://buysense.online/supplier?utm_source=facebook&utm_medium=social&utm_campaign=c04-find-buyers

#exporters #manufacturers #wholesale$t$),
('instagram', 'c04-find-buyers', '2026-12-30T10:30:00Z', $t$Good product, not enough buyers?$t$, $t$https://buysense.online/supplier?utm_source=instagram&utm_medium=social&utm_campaign=c04-find-buyers$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Good product, not enough buyers?

Manufacturers, exporters, wholesalers, farmers and producers can register free on BuySense. Tell us what you sell, your minimum order and the countries you can ship to.

Within 48 hours we email you the buyer requests and likely buyers we find for what you sell. If nothing matches yet, we'll tell you that too.

No promised sales, and no joining fee.

Register: https://buysense.online/supplier?utm_source=instagram&utm_medium=social&utm_campaign=c04-find-buyers

#exporters #manufacturers #wholesale$t$),
('facebook', 'c10-sales-partners', '2026-12-31T10:30:00Z', $t$Do you know businesses that need suppliers?$t$, $t$https://buysense.online/partners/consultants?utm_source=facebook&utm_medium=social&utm_campaign=c10-sales-partners$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Do you know businesses that need suppliers?

We're looking for independent partners in different countries: sales agents, sourcing consultants, freight forwarders and customs brokers.

How it works:
• you introduce a client with a real purchasing requirement
• we search for suppliers and compare the offers
• if a deal completes, you receive a share of our fee, agreed in writing for that deal

It is not a job and there is no salary. No targets, no exclusivity, and nothing to pay to join.

Details: https://buysense.online/partners/consultants?utm_source=facebook&utm_medium=social&utm_campaign=c10-sales-partners

#salesagent #importexport #consulting$t$),
('instagram', 'c10-sales-partners', '2026-12-31T10:30:00Z', $t$Do you know businesses that need suppliers?$t$, $t$https://buysense.online/partners/consultants?utm_source=instagram&utm_medium=social&utm_campaign=c10-sales-partners$t$, 'https://buysense.online/ads/supplier-1080.png', $t$Do you know businesses that need suppliers?

We're looking for independent partners in different countries: sales agents, sourcing consultants, freight forwarders and customs brokers.

How it works:
• you introduce a client with a real purchasing requirement
• we search for suppliers and compare the offers
• if a deal completes, you receive a share of our fee, agreed in writing for that deal

It is not a job and there is no salary. No targets, no exclusivity, and nothing to pay to join.

Details: https://buysense.online/partners/consultants?utm_source=instagram&utm_medium=social&utm_campaign=c10-sales-partners

#salesagent #importexport #consulting$t$)
) AS r(platform, campaign, at, title, link, image, body);
