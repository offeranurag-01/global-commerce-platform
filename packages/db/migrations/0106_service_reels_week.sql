-- Owner, 24 Dec 2026: two reels a day on Facebook and Instagram, "with different different services". 25 to 31 Dec, 5 PM and 9 PM IST,
-- clear of the photo posts. Same series and rules as 0105: no commission rate, no invented price, delivery or match promise.
-- Reject one in Admin -> Marketing to cancel it.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT p.platform, NULL, jsonb_build_object('title', r.title, 'page', r.page, 'campaign', r.campaign, 'videoUrl', r.video, 'text', r.body,
    'link', 'https://buysense.online' || r.page || '?utm_source=' || p.platform || '&utm_medium=social&utm_campaign=' || r.campaign),
  true, 'service-reels', 'approved', r.at::timestamptz, r.at::timestamptz
FROM (VALUES
('plant-gifts', '2026-12-26T11:30:00Z', $t$A gift that is alive$t$, '/our-products', 'https://buysense.online/reels/2026-12-26-plants.mp4', $t$Is baar mithai ka dibba nahi, ek zinda gift do.

Handmade terrariums and bonsai, for a birthday, a wedding, a new home or a simple thank you. Each one is a live plant in glass or ceramic.

See all pieces and order: buysense.online/our-products
Delivery across India. Sending a gift abroad? Ask us about your country first.

#terrarium #bonsai #giftideas #plantgifts #reelsindia$t$),
('reel-requirement', '2026-12-25T15:30:00Z', $t$Looking for a supplier?$t$, '/rfq/new', 'https://buysense.online/reels/2026-12-25-requirement.mp4', $t$Business ke liye supplier dhoondh rahe ho?

Tell us the product, the quantity and where it must be delivered. Raw material, machinery, packaging, software or services: any trade.

We start searching right away and send you what we have found within 24-48 hours. That is a search update, not a quote. Suppliers may quote after that, and you decide.

Free for buyers: buysense.online/rfq/new

#sourcing #procurement #smallbusinessindia #b2b #reelsindia$t$),
('reel-powders', '2026-12-25T11:30:00Z', $t$Vegetable, leaf and flower powders$t$, '/our-products', 'https://buysense.online/reels/2026-12-25-powders.mp4', $t$Haldi, chukandar, gulab, pudina. Sab powder mein.

25 bulk powders and 10 jars. Prices for India are on our page; delivery and GST are extra. Bulk orders start from 10 kg in total. Order on WhatsApp.

See the list: buysense.online/our-products
Buying from outside India? Post your requirement at buysense.online/rfq/new

#vegetablepowder #beetrootpowder #foodbusiness #bakerybusiness #reelsindia$t$),
('reel-compare-quotes', '2026-12-26T15:30:00Z', $t$3 quotes. Which one is right?$t$, '/rfq/analyse', 'https://buysense.online/reels/2026-12-26-quotes.mp4', $t$3 suppliers, 3 quotations. Sahi kaun sa hai?

Don't look at the unit price alone. Add freight, tax, delivery time, warranty and payment terms.

Paste or upload 2 to 5 quotes in our free tool and see the total cost side by side. AI reads the quotes, then plain arithmetic compares them, so you can check every number. Quotes are not stored. No sign-up.

buysense.online/rfq/analyse

#procurement #purchasing #smallbusinessindia #msme #reelsindia$t$),
('creators-open-call', '2026-12-27T11:30:00Z', $t$Creators, tomorrow is the last day$t$, '/', 'https://buysense.online/reels/2026-12-27-lastcall.mp4', $t$Creators, kal aakhri din hai!

Post one Reel with us on 1 January.
• Selected creators get ₹250 by UPI for one approved Reel
• A gift hamper for each of the 10 most viewed Reels, counted on 8 January at 6 PM IST

Who can apply: 1,000 to 5,000 Instagram followers, 18 or over, living in India, public creator or business account.

Email info@buysense.online by Monday 28 December, 6 PM IST. Subject: "1 January Reel". Send your Instagram handle, follower count, city, and confirmation that you are 18 or over.

We send the script and approve each Reel before it is posted. Label it as an ad, with the paid partnership label. Up to 100 places; applying does not guarantee a place. If our launch date moves, we will tell selected creators on 31 December.

This promotion is not sponsored, endorsed or administered by, or associated with, Instagram.

#nanocreators #ugcindia #contentcreatorsindia #reelsindia #buysense$t$),
('reel-suppliers', '2026-12-27T15:30:00Z', $t$Factory ready, but where are the buyers?$t$, '/supplier', 'https://buysense.online/reels/2026-12-27-suppliers.mp4', $t$Maal taiyaar hai, par naye buyers nahi mil rahe?

Register as a supplier and tell us what you make. We review your business. When a buyer's request matches your trade, we email it to you and you can quote.

Registering and quoting are free. We cannot promise orders.

buysense.online/supplier

#manufacturer #msmeindia #exporter #wholesaler #reelsindia$t$),
('reel-price-watch', '2026-12-29T11:30:00Z', $t$Stop checking the price every day$t$, '/watch', 'https://buysense.online/reels/2026-12-29-watch.mp4', $t$Ek hi cheez ka price, roz check karte ho?

Tell us what you want and the most you will pay. We check partner store offers every hour and email you when one matches. A match is not guaranteed, and you always decide and buy yourself.

Free: buysense.online/watch
Some store links are affiliate links.

#pricealert #onlineshopping #smartshopping #reelsindia$t$),
('reel-testing', '2026-12-28T15:30:00Z', $t$Will your material pass or fail?$t$, '/partners/matestlab', 'https://buysense.online/reels/2026-12-28-testing.mp4', $t$Aapka material test mein pass hoga, ya fail?

Ask for a testing quote through BuySense: metals, polymers, ceramics, composites, coatings and finished products. If something broke, failure analysis looks for the root cause. Testing is done by our partner, Matestlab.

buysense.online/partners/matestlab

#materialtesting #qualitycontrol #manufacturing #failureanalysis #engineering$t$),
('c59-corporate-gifting', '2026-12-28T11:30:00Z', $t$A client gift they remember$t$, '/our-products', 'https://buysense.online/reels/2026-12-28-corporate.mp4', $t$Client ko aisa gift do, jo table par rahe.

Handmade bonsai and terrariums for client gifts, welcome kits, team awards and events. Tell us the occasion, how many pieces, your budget per piece and the delivery city.

buysense.online/our-products
Delivery across India. Offices abroad: ask us about your country first.

#corporategifts #employeegifts #bonsai #terrarium #reelsindia$t$),
('c10-sales-partners', '2026-12-29T15:30:00Z', $t$Do you have contacts?$t$, '/partners/consultants', 'https://buysense.online/reels/2026-12-29-partners.mp4', $t$Aapki jaan-pehchaan mein koi importer ya factory hai?

Send us their buying requirement and we look for suppliers. Your share is agreed in writing for each deal and is paid only from fees we receive. No earnings are promised.

Free to join, in any trade: buysense.online/partners/consultants

#salespartner #importexport #businessconsultant #b2bsales #reelsindia$t$),
('register-business', '2026-12-30T11:30:00Z', $t$Business hai, website nahi hai?$t$, '/supplier', 'https://buysense.online/reels/2026-12-30-bizpage.mp4', $t$Business hai, par website nahi hai?

Register your business and get your own page on BuySense, free: what you sell, what you buy and your country. We verify each business first, and your page goes live only with your consent.

buysense.online/supplier

#smallbusinessindia #msme #localbusiness #startupindia #reelsindia$t$),
('reel-digital', '2026-12-30T15:30:00Z', $t$Website or AI automation?$t$, '/rfq/new', 'https://buysense.online/reels/2026-12-30-digital.mp4', $t$Nayi website chahiye, ya kaam ko automate karna hai?

Website design, AI automation, digital marketing or an online course: tell us what you need, your budget and your date. We send you what we have found within 24-48 hours, and you decide.

Free to post: buysense.online/rfq/new

#websitedesign #aiautomation #digitalmarketingindia #smallbusinessindia #reelsindia$t$),
('reel-free-tools', '2026-12-31T11:30:00Z', $t$Work it out before you buy$t$, '/tools', 'https://buysense.online/reels/2026-12-31-tools.mp4', $t$Khareedne se pehle, sahi hisaab laga lo.

Which AC size fits my room? Which TV size is right? What does a website cost? What do my subscriptions cost in a year? 30+ free tools, no sign-up.

buysense.online/tools

#freetools #smartshopping #budgeting #shoppingtips #reelsindia$t$),
('jan-requirements', '2026-12-31T15:30:00Z', $t$What will you buy in January?$t$, '/rfq/new', 'https://buysense.online/reels/2026-12-31-january.mp4', $t$January mein aapke business ko kya khareedna hai? List abhi bhej do.

Rice, spices, packaging, machines, parts or services: any trade. We start searching right away and send you what we have found within 24-48 hours. A match is not guaranteed, and you decide.

Free for buyers: buysense.online/rfq/new

#procurement #sourcing #importexport #b2b #reelsindia$t$)
) AS r(campaign, at, title, page, video, body)
CROSS JOIN (VALUES ('facebook'), ('instagram')) AS p(platform);
