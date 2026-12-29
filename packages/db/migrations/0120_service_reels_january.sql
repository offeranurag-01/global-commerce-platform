-- Owner, 24 Dec 2026: two reels a day on Facebook and Instagram, "with different different services", no end date. 1 to 7 January 2027,
-- 5 PM and 9 PM IST. Same series and rules as 0105 and 0106: no commission rate, no invented price, delivery or match promise.
-- Reject one in Admin -> Marketing to cancel it.
INSERT INTO social_posts (platform, product_id, content, disclosure_included, created_by, status, approved_at, scheduled_for)
SELECT p.platform, NULL, jsonb_build_object('title', r.title, 'page', r.page, 'campaign', r.campaign, 'videoUrl', r.video, 'text', r.body,
    'link', 'https://buysense.online' || r.page || '?utm_source=' || p.platform || '&utm_medium=social&utm_campaign=' || r.campaign),
  true, 'service-reels', 'approved', r.at::timestamptz, r.at::timestamptz
FROM (VALUES
('reel-business-assistant', '2027-01-01T11:30:00Z', $t$Not sure what to write to a supplier?$t$, '/business/assistant', 'https://buysense.online/reels/2027-01-01-assistant.mp4', $t$Supplier ko kya likhein, samajh nahi aata?

Tell our free purchasing assistant what your business needs, in your own words. It writes the request and shows what is missing. You check it and you send it. It never orders or pays for anything.

Any product, any trade, no account needed: buysense.online/business/assistant

#procurement #purchasing #smallbusiness #b2b #reelsindia$t$),
('c49-spare-parts-finder', '2027-01-01T15:30:00Z', $t$Machine stopped, part missing?$t$, '/rfq/new', 'https://buysense.online/reels/2027-01-01-spares.mp4', $t$Machine band hai, aur part nahi mil raha?

Tell us the part number or name, the machine and model, and where it must be delivered. Pumps, motors, packaging machines, workshop machines, vehicles or tractors.

We start searching right away and send you what we have found within 24-48 hours. That is a search update, not a quote. A match is not guaranteed, and you decide.

Free for buyers: buysense.online/rfq/new

#spareparts #maintenance #manufacturing #machinery #reelsindia$t$),
('reel-listing-writer', '2027-01-02T11:30:00Z', $t$Good product, weak listing?$t$, '/sell', 'https://buysense.online/reels/2027-01-02-listing.mp4', $t$Product accha hai, par uske baare mein likhna mushkil lagta hai?

Give our free AI listing writer the facts: size, material, what is included, delivery. It writes a title, key points and a description only from your facts, and lists what buyers may still ask. Check the text before you use it.

buysense.online/sell

#onlineselling #ecommerce #sellers #productlisting #reelsindia$t$),
('c19-find-my-manufacturer', '2027-01-02T15:30:00Z', $t$Your own brand. Who makes it?$t$, '/rfq/new', 'https://buysense.online/reels/2027-01-02-privatelabel.mp4', $t$Apna brand shuru karna hai, par maal banayega kaun?

Skin care, tea, spices, clothing, bags or home items: tell us the product, the quantity and the country you want to sell in.

We start searching right away and send you what we have found within 24-48 hours. That is a search update, not a quote. A match is not guaranteed, and you decide.

Free for buyers: buysense.online/rfq/new

#privatelabel #ownbrand #manufacturer #startup #reelsindia$t$),
('reel-budget-planner', '2027-01-03T11:30:00Z', $t$Fixed budget, long list?$t$, '/ai/budget', 'https://buysense.online/reels/2027-01-03-budget.mp4', $t$Budget fixed hai, aur list lambi?

Enter your total budget and up to 10 items, the most important first. The planner looks for the cheapest real offer for each one in the stores we check, and shows what fits. You decide and buy yourself.

Free: buysense.online/ai/budget
Some store links are affiliate links.

#budgeting #smartshopping #homeoffice #shoppingtips #reelsindia$t$),
('reel-service-providers', '2027-01-03T15:30:00Z', $t$You sell a service, not a product?$t$, '/supplier', 'https://buysense.online/reels/2027-01-03-services.mp4', $t$Aap product nahi, service bechte ho?

Freight, warehousing, design, printing, software, marketing, repair or maintenance: register your business and tell us what you do. We verify each business first. When a request matches your service, we email it to you and you can quote.

Registering and quoting are free. We cannot promise orders.

buysense.online/supplier

#serviceprovider #freelancebusiness #logistics #b2bservices #reelsindia$t$),
('c16-name-your-price', '2027-01-04T11:30:00Z', $t$Name your price first$t$, '/rfq/new', 'https://buysense.online/reels/2027-01-04-nameprice.mp4', $t$Supplier ke price ka intezaar kyun? Pehle aap batao.

Tell us what you need, how many, and the most you would pay per unit. We look for suppliers who may be able to meet it, and send you what we have found within 24-48 hours. A match at your price is not guaranteed, and you decide.

Free for buyers: buysense.online/rfq/new

#sourcing #procurement #wholesale #importexport #reelsindia$t$),
('c25-distributor-wanted', '2027-01-04T15:30:00Z', $t$New country, no distributor?$t$, '/supplier', 'https://buysense.online/reels/2027-01-04-distributor.mp4', $t$Naye desh mein maal bechna hai, par distributor nahi hai?

Register free and tell us what you make, which countries you want and what a distributor must have. We search, and we tell you what we find, or say honestly that nothing matches yet. A distributor is not guaranteed.

buysense.online/supplier

#distributorwanted #exporter #manufacturer #globaltrade #reelsindia$t$),
('reel-widgets', '2027-01-05T11:30:00Z', $t$Run a blog or a website?$t$, '/widgets', 'https://buysense.online/reels/2027-01-05-widgets.mp4', $t$Blog ya website chalate ho? Yeh free mein lagao.

Price comparison, product comparison, a budget calculator or a supplier quote calculator. Two lines of HTML, no sign-up.

Make your widget: buysense.online/widgets
Some stores pay us a commission; that never changes the order of results.

#blogger #webmaster #websitetools #freetools #reelsindia$t$),
('c48-emergency-supplier', '2027-01-05T15:30:00Z', $t$Your supplier just said no?$t$, '/rfq/new', 'https://buysense.online/reels/2027-01-05-emergency.mp4', $t$Supplier ne achanak mana kar diya?

Tell us three things: what stopped, its specification and the date you need it by. Raw material, parts, packaging or services.

We start searching right away and send you what we have found within 24-48 hours. That is a search update, not a quote. A match is not guaranteed, and you decide.

Free for buyers: buysense.online/rfq/new

#supplychain #procurement #manufacturing #packaging #reelsindia$t$),
('reel-ai-assistant', '2027-01-06T11:30:00Z', $t$10 tabs open, still confused?$t$, '/assistant', 'https://buysense.online/reels/2027-01-06-shopai.mp4', $t$10 tab khol liye, phir bhi samajh nahi aaya kya khareedein?

Tell our AI assistant what you want and your budget. It compares real store prices and explains which products fit. Not found? Leave a request and we keep looking. A match is not guaranteed, and you always choose and buy yourself.

Free: buysense.online/assistant
Some store links are affiliate links.

#aiassistant #onlineshopping #smartshopping #pricecomparison #reelsindia$t$),
('c23-unused-capacity', '2027-01-06T15:30:00Z', $t$Is a factory line standing idle?$t$, '/supplier', 'https://buysense.online/reels/2027-01-06-capacity.mp4', $t$Factory ki ek line khaali padi hai?

Register free and tell us what you can make, your minimum order, your usual lead time and the countries you can ship to. When a request matches your trade, we email it to you and you can quote.

We verify each business first. We cannot promise orders.

buysense.online/supplier

#contractmanufacturing #factory #manufacturer #msme #reelsindia$t$),
('c60-startup-procurement', '2027-01-07T11:30:00Z', $t$Opening a new business?$t$, '/business', 'https://buysense.online/reels/2027-01-07-newbusiness.mp4', $t$Naya cafe, clinic, ya dukaan khol rahe ho?

Furniture, lights, equipment, uniforms, packaging, billing software: post what you need and we search for suppliers. Compare the quotes you get, and you decide. A match is not guaranteed.

Free for new and small businesses: buysense.online/business

#newbusiness #startup #cafebusiness #smallbusiness #reelsindia$t$),
('reel-directory', '2027-01-07T15:30:00Z', $t$Who sells it? Who buys it?$t$, '/companies', 'https://buysense.online/reels/2027-01-07-directory.mp4', $t$Kaun si company kya bechti hai, aur kya khareedti hai?

Search our free business directory by product, service, company or country. Each page goes live only after we check the business. Do your own checks before you pay anyone.

buysense.online/companies
Your business can have a page too, free.

#businessdirectory #b2b #suppliers #smallbusiness #reelsindia$t$)
) AS r(campaign, at, title, page, video, body)
CROSS JOIN (VALUES ('facebook'), ('instagram')) AS p(platform);
