# Changelog

## Unreleased — 31 Dec 2026 — Open buying requirements, and things suppliers and buyers can share (S12.8, migration 0130)
- New public page /requirements: open public tenders from sources whose licence lets us show them, searchable by word, country and trade, with the closing date. The buying organisation and the notice link are shown only to a signed-in, registered business, which bids itself.
- Registered suppliers see open tenders that match what they sell, with the reason, in their portal.
- Every approved company page gets a visiting card, a QR code, a catalogue that prints or saves as PDF, and a badge for its own site. The badge says "Verified" only with the date of a real check. No prices in the catalogue.
- Company pages, cards and catalogues no longer show the company's website, and contacts typed into a description or item name are taken out: a quote request through BuySense is the only contact.
- Share buttons on company and comparison pages; a sourcing assistant widget for other sites. Each shared piece has its own utm_source.
- A buyer can show an open request on that page from "My requests for quotation", in a public text the buyer writes, and take it off at any time. Verified suppliers can add offers (surplus stock, free capacity, distributors wanted), shown at /offers without the supplier's name. Texts with contacts or the company's name, and offers with a price, are refused. Nothing shows before we approve it in Admin, Procurement, Public listings (migration 0130).
- Verified suppliers can tick a box to get new matching public tenders by email, at most one a day (off by default). Partners see the requests that came through their link and how far each one is at /partners/results, without the client's text. Buyers can ask again for the same item from their request list.
- Admin can hide a notice: POST /api/admin/requirements/:id/hide {"hidden":true}, audited. No button for it yet.

## Unreleased — 31 Dec 2026 — Newsletter emails signed Team BuySense (S17.7, R109, R150)
- Owner, 31 Dec: emails and messages from BuySense carry the sender name Team BuySense. The newsletter's confirmation email and its issues are now signed that way.
- Owner, 31 Dec: quotations between private buyers and sellers go through BuySense, tenders excepted. The sign-up page says so.
## Unreleased — 31 Dec 2026 — WhatsApp email alert: waited for, tried twice, shown in Admin (S17.6, no migration)
- The site now sends the "New WhatsApp message" email before it answers Meta (at most 8 seconds), tries a failed one once more, and Admin → WhatsApp shows whether the last one went out and, if not, why.
- Why: two live test messages on 31 Dec were stored, but no alert email arrived. The cause is not proven: the runtime log shows no crash, and a refused email was recorded only in the database.
## Unreleased — 1 Jan 2027 — Buyers read that quotes come through BuySense (S12.7, no migration)
- The request form, the assistant page, the confirmation email and the confirm page said that suppliers quote the buyer. They now say that quotes reach the buyer through BuySense, as the owner decided on 31 Dec. Text only.
## Unreleased — 31 Dec 2026 — 20 new plant and gift items, all plant prices +20% (S18.1a, no migration)
- Owner, 31 Dec, 6:22 PM IST: add the products the studio added, raise the price by 20%, no studio logo or name.
- 20 items added to /our-products, each with its own page and in the affiliates' list: moon cactus, succulents, ficus bonsai, braided money plants, a fittonia, a glass terrarium garden and a candle holder (39 items now).
- Our price is the shop's price plus 20% (10% before), for old and new items. Five older items had also become dearer in the shop.
- None of the 20 can be paid online yet: their GST rate waits for the CA. They are ordered on WhatsApp.

## Unreleased — 31 Dec 2026 — Private deals go through BuySense in every automatic email (S12.7, S17.6, no migration)
- Owner, 31 Dec, 1:22 and 1:23 PM IST: private quotations go through us; no buyer or seller details before the order is final and both sides agreed to our terms.
- First answer to a business buyer: how many suppliers we found, what kind and in which country, no longer their names, links and prices. Our team sees them in Admin, Procurement. Shoppers still get shops to buy from.
- New supplier's first email: how many likely buyers and in which countries, no longer their names and websites.
- A buyer who picks a quote no longer sees the supplier's company name at once. Email addresses, websites, phone numbers and the writer's own company name are taken out of request and quote texts the other side reads.
- Public tenders: supplier emails no longer ask for a price; the supplier bids itself (owner, 29 Dec). The tender email to buyers no longer says "We don't bid ourselves".
- A new supplier is no longer matched to a request by a small word such as "for".
- Follow-ups say "our", not "my" (signed Team BuySense).

## Unreleased — 30 Dec 2026 — Social post wording covers every trade (S17.4, no migration)
- Automatic posts named only food as examples. They now name one entry of the Admin market list plus a product and a service from other trades, different each day.
- The developer post no longer says "In development; join the waitlist": the API, the MCP server and self-serve keys are open. Only agent checkout is still in development.
- On Instagram, "Register here:" is followed by "Link in bio" and the page, instead of nothing.
## Unreleased — 29 Dec 2026 — WhatsApp messages in Admin, through Meta's own connection (S17.2, S17.6, migration 0128, OFF by default)
  30 Dec addition: older chats sent once after linking, people with a WhatsApp username, and an Admin button to finish the linking (refuses unless the number is still in the phone app).
- Messages sent to our connected WhatsApp number are stored (text encrypted, deleted after 12 months) and shown in Admin → WhatsApp; the owner and info@ get an email.
- 31 Dec addition: an admin can write first with one of six texts the owner approved (they still need Meta's approval), only to a person who agreed to WhatsApp messages: the tick on our forms, or a written request of theirs, noted with place and date. At most 5 a day, one per person a day, and no third one without an answer. Texts are signed Team BuySense.
- An admin can answer for 24 hours after the person's last message. Never after STOP, and never by itself. A reply that names money, payment or a promise needs the owner's yes ticked.
- Off until WHATSAPP_API=on and four values from the Meta app are set. Not tested against Meta itself yet.

## Unreleased — 31 Dec 2026 — A clearer confirm step after a quote request (S12.7, no migration)
- After sending, the page says "One last step: open your email", shows the address used and mentions the spam folder, instead of "Request posted", and on a phone it is scrolled into view. The confirmation email names the request and the link first.

## Unreleased — 30 Dec 2026 — The assistant is offered before the quote form on phones (S12.7, no migration)
- On a phone the link to the free purchasing assistant came after the whole form on /rfq/new. One line above the form now offers it.

## Unreleased — 29 Dec 2026 — Purchasing opportunity newsletter (S17.7, R109, migration 0125)
- New page /opportunities (linked from /supplier): sign up for open buying needs by email, at most one a day. Its own list and consent wording, confirmation by email, one-click stop. The weekly shopping picks list is not used for it.
- Admin API: GET /admin/opportunities (counts by source), POST /admin/opportunities/issues (today's issue only, once), POST .../:date/withdraw. A36 sends today's issue hourly in batches of 20, never late and never twice. No screen in Admin yet.

## Unreleased — 29 Dec 2026 — Affiliate recruiting posts (D21)
Migration 0127 queues four photo posts for Facebook and Instagram, 31 December to 5 January, none on 1 January. Owner's "start" of 29 Dec, 6:29 PM IST. No commission rate and no earnings promise.
## Unreleased — 29 Dec 2026 — AI phone calls reach the owner by email (no migration)
- New address POST /api/webhooks/phone-call. Bolna, which runs our AI phone number, posts each finished call there; the owner's alert address gets the caller's number, time, summary, details noted and the conversation, with a copy to the business mailbox.
- One email per call, at most 60 in 24 hours. Only calls of our own assistant count. Nothing is sent to the caller and nothing is counted as a request or a sale.
- After the deploy, the address still has to be entered in Bolna (Extractions, Webhook URL).
## Unreleased — 29 Dec 2026 — Clean product texts in search results (S14, S16, no migration)
- 120 of the 140 product pages given to Google carried raw supplier text as their search description ("Overview: Unique&nbsp;design"), and 29 shared the same words. A12 now builds it from the cleaned text: one sentence that says what the item is, else the product's name and stated facts. No size notes, headings, HTML codes or unproven claims. Old texts are rewritten at A12's next run.

## Unreleased — 29 Dec 2026 — Shorter quote request form, honest visitor counts (S12.7, S26, no migration)
- /rfq/new shows four things first: what you need, quantity, delivery country and email. Price limit, date, specifications, company and WhatsApp are under "More details", which opens by itself when it already holds a value. What is sent to us is unchanged.
- The button says "Send my request (free)". Below it: no sign-in, no payment, and which company runs BuySense. The floating "Ask AI" button no longer covers the form on phones, and the page has one main button.
- A browser that has signed in to Admin is no longer counted as a visitor (a request it sends still counts). Page and form counts now show the visitor's country, read from the device's time zone as a daily total; no IP address or identifier is stored. The privacy page says so.

## Unreleased — 29 Dec 2026 — Partner items stay on sale between slices (S8.3, S26.3, no migration)
- A large partner feed is read whole on every run but imported in slices, so most of its items passed the 24-hour price limit and left the shop until their slice came round again. Every run now also updates price, stock and link of all items that feed already supplied. It creates nothing new and never touches our own prices.
## Unreleased (30 Dec 2026, DIV)
- A37 buyer and supplier first emails also stop while ALL emails of the last 7 days (every stream and source in outreach_log) bounced above `interest_only.bounceStop` (3%), owner's approach change 30 Dec, point 5. Result field `interestOnly.allBounceRate`. Test: interest-only.int.test.ts.

## Unreleased — 28 Dec 2026 — The purchasing assistant takes services too (S12.7, R110)
- A business that needs a service (cleaning, freight, maintenance, a website) can now ask for it: the assistant recognises it, no longer asks "how many", and /assistant and the shop search send it to the right place.
- New unit "service" on the request form. A service request is never matched to shop products or product makers. No migration.

## Unreleased — 29 Dec 2026 — Consultant terms 2026-12-29 (D21g, no migration)
- The consultant terms promise a search update within 24 to 48 hours instead of quotes within 72 hours. A registered client stays recorded for 12 months (no share is set by this), and the first dated registration counts.
- Affiliates may introduce business buyers under the same terms. The affiliate page and the affiliate panel link to that programme.

## Unreleased — 29 Dec 2026 — Service reels for 1 to 7 January 2027 (S17.4)
Migration 0120 queues 14 reels for Facebook and Instagram, 5 PM and 9 PM IST, each on a different service, for buyers, sellers and service firms in any country. Approved by the owner on 29 Dec. The captions make no price, delivery or match promise.

## Unreleased — 28 Dec 2026 — One price list per store in each country (S8.3, no migration)
- When a store sends both local and foreign price feeds for a country, only its local prices are listed there. In the US shop this removes the euro and Canadian copies of one scanner store's items. A store that has only foreign prices in a country stays listed.

## Unreleased — 28 Dec 2026 — Phone view and clearer shop items (S8, no migration)
- On phones, dropdowns and text boxes use 16px text, so iPhones no longer zoom in when one is tapped.
- On phones, the page heading and the analytics question take less room, so the first field of a form shows without scrolling. Both answers stay equally available.
- The feed import refuses items whose title is only a price or a term ("Lifetime $20") and items titled in Chinese, Japanese or Korean for countries that don't read them. A link to a photo album page is no longer used as a product photo. Such items already on sale come off at the feed's next complete import.

## Unreleased — 27 Dec 2026 — Distinct plant names (S18.1a, no migration)
- Eight plants that shared a name, or nearly did, now have names taken from what their photo shows (shape, pot colour). Page addresses, prices and GST groups are unchanged. No size is given, because none is known.

## Unreleased — 27 Dec 2026 — Sign-up from every country, affiliate codes on Indian orders
Migration 0119 (india_orders.affiliate_code).
- The account sign-up and profile listed only the 24 shop countries, with the United States already chosen. They now list every country we work with and ask the person to choose.
- Countries we don't work with are left out of the affiliate, consultant and supplier forms, and the API refuses them with a clear message.
- An online order in India (Cashfree) now keeps the affiliate link that brought the buyer, and the sale is credited once the payment is confirmed; a credit lost to a restart is recovered by the daily run. Test orders, unpaid orders and the affiliate's own orders never count. The price does not change.
- The business directory shows full country names for every country.

## 27 Dec 2026 — Purchasing assistant: right visitors, easier to find (S12.7, R110)
- Fix: /assistant sent some shoppers ("200 watt speaker", "1000 piece puzzle", "2026 calendar") to the business assistant. A size, pack or year is no longer read as a quantity.
- Trade words without a number ("need supplier for packaging boxes", "import tiles from India") now open it.
- Links from the homepage business band, /rfq/new and trade-size shop searches; the assistant page links back to the shop. Admin agents list shows 7-day AI cost and calls. No migration.

## Unreleased — 26 Dec 2026 — Supplier sign-up and company pages
Migration 0117 (shopping_requests.supplier_id).
- "Request a quote" on a company page now really reaches that company: the request records it, the company sees it first in its portal and alert email, also when its words or delivery countries don't match. Before, the page promised this but nothing recorded which company was asked.
- Draft answers offered to the owner linked to /supplier/register and /business/rfq, which did not exist. The drafts now link to /supplier and /rfq/new, and both old addresses redirect.
- Our own "TEST -" requests no longer show in suppliers' portals or in the open request count.
- /supplier names each kind of open need (requests to quote on here, businesses asking, public tenders) instead of one total.
- Supplier registration: no country is chosen in advance (it was United States), and "Create a free account" is the main button for signed-out visitors.
- Product picture text drops suppliers' notes to resellers.

## Unreleased — 25 Dec 2026 — Service reels keep their own places in the daily limit (S17.4)
On 25 Dec, four other posts and the day before's reels filled the 6 places, so the 5 PM reel reached Instagram at 7:15 PM. On Facebook and Instagram, other posts now stop at 4 in 24 hours, and reels have their own limit of 3. Reels are now recognised by their series marker, because half of them have a campaign name without "reel-" and missed the priority order. No migration. Test: worker post-priority.int (+1).

## Unreleased — 26 Dec 2026 — One withdrawn supplier product no longer stops the import (S8.1)
When CJ answers that a product "has been removed from shelves", A06 skips it, takes its offers off sale in every country and imports the rest. Before, that one answer failed every run from 26 Dec 07:15 UTC, so prices, stock and new products stood still. Any other supplier error still fails the run and changes nothing. The run summary shows `withdrawn`. Test: worker suppliers.int.
## Unreleased — 25 Dec 2026 — Free purchasing assistant for businesses (S12, owner 25 Dec, R110)
- /business/assistant: a business says what it needs in its own words; the request form is filled in, missing quantity, country or date is named, and up to 3 product questions are asked. The buyer checks and sends it through the existing POST /rfq (email confirmation unchanged). No migration.
- POST /rfq/assist reads the text and stores nothing. AI reads at most ASSIST_DAILY_AI (30) texts a day in all and 5 per visitor, inside the USD 2 daily cap, recorded under A41; otherwise plain rules (packages/core purchase-brief.ts) read it. Quantities, unit prices and dates the buyer did not write are dropped.
- /assistant sends trade-size requests ("600 kg neem powder to Dubai") there; before, it showed unrelated shop products.

## Unreleased — 25 Dec 2026 — Merchant Center "Misrepresentation" fixes
Supplier claims we cannot prove (quality superlatives, "non-toxic", UV, health, guarantees) are dropped from product pages and the US feed (core UNPROVEN_CLAIM, feedDescription). The feed uses our own summaries or the cleaned text, never raw supplier HTML, and leaves out items whose title makes such a claim. Shipping policy: who fulfils orders, and the US duty line replaced with wording we know is true (de minimis suspended). About page: who we are and the two kinds of offers. Tests: core unproven-claims, listing-text.

## Unreleased — 25 Dec 2026 — Product Finder adds new items every day again (S8.1, S8.2)
Owner, 25 Dec: more and more products for affiliates. A62's market sourcing read the same first items for each keyword every three days, so it added nothing after 22 Dec. It now skips items the site already has, carries on to the supplier's next page and starts again after the last one. At most 100 new items a day (PRODUCT_FINDER_TREND_DAILY); the quality, price and compliance checks are unchanged. No migration. Test: worker shopping-agents.int.
## Unreleased — 25 Dec 2026 — Automatic emails only to real buyer or supplier interest (D22n)
Owner 25 Dec, 6:09-6:12 PM IST: no general emails; 100-150 a day in all; each email about the company's own need. Migration 0116 adds the setting `interest_only` (on; totalDaily 150 counting hand-written owner_outbox sends; buyerDaily 50; supplierDaily 25; bounceStop 3%; levels ["asked"]). While on: buyer first emails and follow-ups only to buyers that posted a requirement, with the item and the notice link (tenders also show the closing date); no general, testing, award or campaign emails; supplier emails only for a confirmed RFQ, open tender or posted buyer need, logged as campaign `request`; each stream stops for the day above its own 7-day bounce stop. Test: worker interest-only.int (6).
## Unreleased — 25 Dec 2026 — Our own text on the 15 most-viewed product pages (AdSense thin content)
The supplier overview on these pages was boilerplate or wrong (a car-wash brush on a car seat bag, shipping-label text on a power bank). apps/web/lib/product-summaries.ts holds a short summary per product id, written from the specifications only; it replaces the overview text, meta description and JSON-LD description. The specs table stays. Test: web product-summaries.

## Unreleased — 25 Dec 2026 — Category page introductions (AdSense thin content)
All 18 category pages get an original introduction and a "What to check before you buy" list (apps/web/lib/category-intros.ts), on the main list only. No prices, ratings, reviews or delivery promises. Test: web category-intros.

## Unreleased — 25 Dec 2026 — AdSense: correct ads.txt, ad-cookie disclosure
- /ads.txt used the wrong certification ID; now Google's TAG ID `f08c47fec0942fa0` (same line as the owner's other sites).
- Privacy and cookie policies disclose Google AdSense advertising cookies and how to opt out (AdSense policy). Still no ad script on the site.

## Unreleased — 25 Dec 2026 — 27 December creators reel: new terms (S17.4)
Migration 0115 swaps the video and caption of the waiting last-call reel (27 Dec, 5 PM IST) for the owner's 25 Dec terms: Rs 250 to 500 agreed before recording, 1,000 to 10,000 followers. The old video is removed from the site. Test: worker service-reels.int.

## Unreleased — 25 Dec 2026 — Buyers with a posted requirement are not held by the Christmas and New Year closures
Owner, 25 Dec (permanent): a real buyer gets our first email the same day, or the next day at the latest. On the short closures (UK, Canada, Australia, New Zealand holidays and season weekends; the Christmas-day countries on 24-26 and 31 Dec-2 Jan), first emails to buyers with need_level 'asked' still go. General first emails and all follow-ups wait as before; the US stays held until 2 Jan; caps, per-country limits, bounce, suppression, hold and duplicate rules are unchanged. Limits on the pass: at most 20 such emails a day (spread over the hourly runs), and none while emails to proven leads bounced above 5% in 7 days (20+ sent). A37's buyer result shows askedHolidayPass and askedHolidayGuard. Tests: holiday-calendar.int (+2).

## Unreleased — 25 Dec 2026 — Facebook and Instagram: waiting posts go out by priority
When the 6-a-day cap is full, A33 now sends the waiting posts in this order: service reels, the creator call, the 1 January launch posts (utm_campaign=launch-100), then the rest, oldest first within each. The cap, the 36-hour expiry and each post's scheduled time are unchanged; no post is deleted. No migration. Test: worker post-priority.int (1).

## Unreleased — 25 Dec 2026 — Outreach holds: companies we write to by hand get no automatic email
Migration 0114 (outreach_holds). For MATEST (and any thread) writing to companies by hand from info@.
- A hold is a domain (covers subdomains) or one address (for free-mail senders; a whole free-mail domain is refused). Optional end date.
- Skipped while held: A37 supplier first emails and follow-ups, buyer first emails and follow-ups (all campaigns), seller matching, supplier welcome lists; award and tender finders don't add a held company as a lead. The owner outbox ("Send email from info@") is NOT blocked.
- Admin: GET /admin/procurement/outreach/holds (with automatic emails ever sent to each), POST .../holds (1-50 targets, reason, until), POST .../holds/remove. Audited.
- Tests: core outreach-holds (3), worker outreach-holds.int (3).
## Unreleased — 25 Dec 2026 — Jars wait for the FSSAI number; order checks in Admin
- INDIA_SHOP.jarFssai (14 digits, null today). FSSAI's e-commerce rules: a food listing must show the seller's licence number. Until it is set, shoppers can't pay for jars and the India feed leaves them out; the owner's admin test still can. Once set, each jar page shows "FSSAI licence no. ...". Plants are unaffected.
- GET /admin/india-orders now shows, per order: Cashfree payment id recorded, webhooks received, notified time, and the buyer email and owner alert with the mail server's status (for the owner's first test order).
- Order emails leave out "includes GST of Rs 0" when no GST applies (plain plants).
## Unreleased — 25 Dec 2026 — Request form: units, better first answer; browser titles without reseller notes
No migration.
- Quote form: a unit beside the quantity (pieces, kg, tonnes, litres, metres and others). It is written into the request text, so emails, supplier alerts, the supplier portal and Admin all show it. Before, 600 kg reached suppliers as "600 units". POST /api/rfq takes an optional `unit`; leaving it out means pieces, as before.
- First answer (A40): collected suppliers are offered only when more than half of the product words fit their category. Before, one shared word was enough, so "steel water bottles" could bring a water-treatment company. No price x quantity estimate when the buyer asked in kg, metres and so on.
- Confirmation page: a business buyer reads the 24-48 hour promise the form made, not the shopper text about catalogue matches.
- Product browser titles and search descriptions drop suppliers' notes to resellers ("Banned From Amazon"), for new and already stored ones.

## Unreleased — 25 Dec 2026 — India checkout: the owner's GST and delivery figures; TEST quote requests stay internal
- INDIA_SHOP (packages/core own-products-in.ts): GST 5% on powder jars, 0% on plain live plants (owner: "gst - correct"). Terrariums and plants in a decorative pot or with a figurine stay off online payment until the CA gives a rate (gstDecorated null).
- Delivery (owner: "make 99 per box for single and upto five 299"): Rs 99 for one item, Rs 299 for 2 to 5 items, anywhere in India; above 5 items the checkout refuses and points to WhatsApp. Plants have their own delivery setting (same figures today). Config returns delivery per quantity; quantity choice stops at 5.
- Pages show the GST-included price and the delivery rule; the Merchant Center India feed lists only items with a GST rate and sends the Rs 99 one-item charge. Shoppers still can't pay until CASHFREE_CHECKOUT=on with production keys.
- Internal test requests: a business request whose text starts with "TEST -" from an @buysense.online address goes through confirmation and A40's first answer, but supplier alerts, supplier welcome lists, open demand in outreach and seller matching all skip it (core test-requests.ts).
- Tests: core india-shop (4) and test-requests (2); api india-checkout (now 7 with the over-5 check); web pages and feed updated.
## Unreleased — 25 Dec 2026 — Admin read: automatic emails by version and by country
- GET /admin/procurement/outreach/breakdown?days=7 (read only, counts only): sent, bounced and replied per email version (campaign tag, else the first 4 words of the first subject), buyers and suppliers apart; and emails sent per IST day and prospect country. For the Tracker countries check and DIV's 6:45 PM report.

## Unreleased — 25 Dec 2026 — India checkout for our own jars and plants (Cashfree), switched off
Migration 0113 (india_orders, cashfree_webhook_events). Owner, 25 Dec: "then lets go with cashfree".
- packages/core own-products-in.ts: the studio plants and powder jars moved here from apps/web, plus INDIA_SHOP (GST rates, whether plant prices include GST, one delivery charge; all null until the owner sets them) and indiaQuote(), so the pages, the Merchant Center India feed and the checkout use one price.
- API: GET /india-checkout/config, POST /india-checkout/orders (totals from our prices only, Cashfree Create Order with an idempotency key), GET /india-checkout/orders/:ref and POST /india-checkout/webhook (HMAC on the raw body, timestamp within 10 minutes, each event once). An order is paid only after Cashfree's Get Order says PAID for the same amount in INR. Receipt to the buyer, alert with the delivery address to the owner. Admin: GET /admin/india-orders, POST /admin/india-orders/:ref/status (shipped, delivered).
- /checkout/availability/IN reports Cashfree live only when CASHFREE_CHECKOUT=on with production keys and the figures set (the India feed waits for it). CASHFREE_CHECKOUT=admin lets only the owner (admin with MFA) pay, for the first real test.
- Web: every jar has its own page with the jar price first (INDIA_FEED.jarPagesLive=true); Buy now with quantity on jar and plant pages when open; /checkout/india and /checkout/india/return. Once figures are set, pages show GST-included prices and the delivery charge instead of "plus GST" and "we confirm the price before you pay". Bulk powders stay on WhatsApp. WhatsApp ordering stays everywhere.
- Shipping, returns and privacy pages: India sections for own products and Cashfree (need the owner's OK).
- Tests: api india-checkout.int.test.ts (7), web own-product-pages (jar pages, prices after figures are set).

## Unreleased — 25 Dec 2026 — A37 emails: an interrupted run never sends twice or leaves a send unrecorded (S10.4)
Migrations 0111 (index on email_log.related_id) and 0112 (full company address in both automatic email streams, as on the site).
- 24 Dec: 24 of 84 A37 runs failed (17 cut by a restart or the 15-minute limit, 7 by a database connection timeout, the latter retried since PR 161).
- Each run first settles old 'draft' outreach rows from email_log: sent -> sent (real send time, prospect contacted), failed -> failed, skipped -> removed. A draft with no email_log row stays, and follow-ups treat it as sent at that step, so it is never repeated.
- One run sends at a time (lease per stream, renewed after every email): a retry started after the 15-minute cut-off no longer sends alongside the old run.
- sendMail never reports a delivered email as failed when recording it fails (it used to, and the caller could send it again).
- Run results now include `reconciled` counts.
## Unreleased — 25 Dec 2026 — India Merchant Center feed, ready but empty (owner: "lets go with cashfree")
No migration.
- New `/feeds/google-merchant-in.xml` for our own plants and powder jars in India, separate from the US feed.
- It lists nothing until all of these hold: India checkout is live (`/checkout/availability/IN`), the owner's GST rates and India delivery charge are set in `lib/india-feed.ts`, and `MERCHANT_IN_FEED_ITEMS` names the items (start with 2-3; `all` later).
- Prices include GST; every item carries the India delivery charge, its own /our-products page and its real photo; no maker or studio name.
- Bulk powders are left out (sold from 10 kg). Jars wait for pages of their own that show the jar price first (`jarPagesLive`).
- Test: `apps/web/test/india-feed.test.ts`.

## Unreleased — 25 Dec 2026 — Sitemap lists only product pages with content of their own (S16.5, AC22)
No migration.
- Search Console on 25 Dec: 52 pages indexed and 1,497 "discovered, currently not indexed". A new site gets little crawl, so the sitemap now points Google at its strongest product pages first.
- `/catalog/sitemap` lists a product only if it is indexable AND has a description of at least 300 characters AND at least 3 specs, richest first, at most 200 (`SITEMAP_MIN_DESCRIPTION`, `SITEMAP_MIN_SPECS`, `SITEMAP_MAX_PRODUCTS`).
- Thin product pages are not hidden or set to noindex; they stay reachable through links. Static pages, own products, guides, categories, tools and business pages are listed as before.
- Test: `api.int.test.ts` "sitemap lists only product pages with real content of their own".

## Unreleased — 25 Dec 2026 — More of our own items in Singapore and Canada (owner: "Search more products which can be given to affiliates") (S14.3)
No migration.
- `syncCountryOffers()` looked at the 60 most viewed own products per country; now 200 (`COUNTRY_OFFER_PRODUCTS`, at most 300). Up to 60 delivery quotes per pricing run instead of 24 (`COUNTRY_OFFER_QUOTES_PER_RUN`), and the run stops after 200 seconds (`COUNTRY_OFFER_MAX_MS`) so other agents are not held up.
- Offers on sale whose quote is about to expire are asked first. A product the supplier can't deliver to a country, or not at a sensible price, is asked again after 7 days instead of daily.
- Unchanged: real supplier delivery costs only, the same margin and price limits, and no US price is touched.

## Unreleased — 25 Dec 2026 — Gap fixes (owner: "Find more gaps in marketing and other areas and fix them") (S9.5, S14, S16.5, S16.7, S27, S28.2)
Migration 0109 (archives duplicate guides; nothing is deleted).
- Buying guides: A26 overwrote the category A25 stores, so the "no guide in 30 days" rule never matched and 33 guides covered 4 categories. A26 now adds to it, and a category also counts as covered by the guide's own products. The newest guide per category stays; the others redirect to it.
- Titles: notes suppliers write to resellers ("Banned From Amazon", "Prohibit Tk Sales") are left out on the site and in the Google feed.
- Keyword screen v3: needling devices and "famous brand" titles go to review. A09 now also checks the titles of live products once per list version, except those the owner reviewed.
- Policy pages: "Draft pending legal review" is gone from the information pages and from Shipping and Returns (approved 17 Dec). It stays on terms, privacy, cookies, the two disclosures, digital downloads and intellectual property.
- Database: one more try when no connection could be made in time (the database was still waking up). A statement that may have reached the database is never repeated.
- Search tags: canonical addresses on policy, supplier and developer pages, descriptions on policy pages, own titles for plants that share a name, and the brand once on /refer.

## Unreleased — 25 Dec 2026 — Five business sourcing guides (SEO, owner "What about seo??")
No migration.
- New /guides pages for business buyers: importing rice from India in bulk, specifying school furniture, buying LED lighting for projects, specifying corrugated boxes and export packaging, and replacing a supplier that let you down. Each ends with a button to /rfq/new tagged utm_source=guide, utm_campaign=guide-<slug>. They describe how to specify and compare, and claim no stock, prices or suppliers. They join the sitemap automatically.

## Unreleased — 24 Dec 2026 — Named sender in automatic emails (D22m)
No migration.
- Automatic buyer and supplier emails are now signed "Anurag Srivastava", with the team line from settings and "Phone: +91 91515 54418", both already public on /legal/contact. No job title. Volumes, caps and the bounce brake are unchanged.

## Unreleased — 24 Dec 2026 — Better terms for the first 100 affiliates (owner's choice on a card) (S18.1a)
No migration.
- The first 100 to join get better terms for 90 days from the day Admin confirmed their first post. The figures are set in Admin → Affiliates and kept in the database; until then everyone has the normal terms. Affiliates see theirs privately; public pages say only that the terms are better.
- Plants sent abroad and powders keep the normal rates. Recorded sales never change. Affiliate terms version 2026-12-24e.

## Unreleased — 24 Dec 2026 — First post, first real visitor, first sale for every affiliate (owner: "Track each stage independently") (S18.1a)
Migration 0107.
- The affiliate panel shows four first steps (link copied, post published, real visitor, sale) and what comes next. The affiliate pastes the link of their post; it can be changed until Admin has checked it.
- Posts ready to copy: 2 reels, 4 posters and captions with the affiliate's own link and the disclosure.
- A real visitor scrolled, tapped, typed or stayed 5 seconds. Known bots, the affiliate's own browser or sign-in, and browsers that opened Admin → Affiliates are left out. Never more than the clicks.
- Admin → Affiliates counts each stage on its own, shows what each affiliate needs next, and has "I saw this post, it is live" or "clear it".

## Unreleased — 24 Dec 2026 — "Our products" instead of studio names (owner: "insted of company name just write our products", "same for vegetable powder etc") (S18.1a)
No migration.
- /our-products, /affiliates, the affiliate panel, the affiliate terms (version 2026-12-24d) and the affiliate email no longer name a studio, maker or supplier. The heading is "Our products", with the kind of product under it. The seller's legal name stays in the Amazon.in note and the footer.
- Product addresses, prices, photos, order messages and commissions are unchanged. A test fails if a name comes back.

## Unreleased — 24 Dec 2026 — Two reels a day on Facebook and Instagram (owner: "make reels and post twice a day") (S17.4)
Migration 0105 (the first two reels, 24 Dec at 7 PM and 9 PM IST: creators for 1 January, affiliates). Migration 0106 (14 more, two different services a day, 25 to 31 Dec at 5 PM and 9 PM IST).
- The videos have a Hinglish voiceover (Kokoro, open source, Apache 2.0), captions, and music made for them. They are served from /reels.
- A33 posts at most 6 a day on Facebook and Instagram each (was 3), so the reels do not push out the photo posts.

## Unreleased — 24 Dec 2026 — Affiliates sign up and sign in on the account pages, and get their own panel (owner: "at sign up page and login page also") (S18.1a)
Migration 0103 (accounts may register as an affiliate).
- Sign-up has an "Affiliate" choice with the affiliate terms; the person joins only after confirming the emailed code. Sign-in has "Customer or business" or "Affiliate" and opens the panel. People who joined with the short form keep their code when they make an account with the same email.
- /affiliates/me is the affiliate's panel: clicks, sales, commission earned, in the 30-day wait, due and paid, each sale with its status, payment date and reference, and all links. Asking with email and code still works.
- Admin → Affiliates lists everyone who joined with email, clicks, sales, commission waiting, due and paid; "To pay now" with one payment per affiliate and currency; and "Payments you made" with date, amount and reference. The amount must equal what is due, and each payment is audited. The tab shows the number joined, and Overview has two affiliate tiles.
- No rates on any public page.

## Unreleased — 24 Dec 2026 — Powders to order on WhatsApp, for affiliates too (owner: "make it available for affilates too") (S18.1a)
No migration.
- /our-products lists 25 bulk powders for India at the owner's prices per kg (smallest order 10 kg in total; delivery and GST extra), and 10 jars with the owner's price each (delivery and GST extra). The jar pictures come from the owner's photo with the brand covered.
- No health claim, stock or label detail is stated.
- Affiliates get a link for each powder. Public terms version 2026-12-24c names powders and forbids health claims; no rates are shown. Admin → Affiliates has the owner's powder commission (jars, bulk), kept in the database and not in this public code; until it is set, a powder commission stays empty.

## Unreleased — 24 Dec 2026 — An empty supplier answer no longer hides our products (S7.2)
No migration.
- 24 Dec, 12:00 PM IST: CJdropshipping answered one product-list request with an empty list. A06 took it as a complete pass and marked every CJ offer stale, so the US shop fell to 1 item we sell ourselves, although the account holds 261.
- An empty list from a supplier whose products we already have is now a failed read: offers stay as they were, the owner sees one action, and the list is read again after 30 minutes instead of 6 hours. Offers nobody has confirmed for days still go off sale (A14).

## Unreleased — 24 Dec 2026 — Commission details are private (owner: "dont disclose this to site") (S18.1a)
No migration.
- /affiliates, its title and description, the public terms (version 2026-12-24b), the affiliate disclosure, the public products API and the script files no longer say how the commission is worked out or what an item earns.
- People who joined see their rates and each item's estimate right after joining, on /affiliates/me and in the welcome email. The terms say so, and that they may leave if the rates do not suit them. Amounts and payouts are unchanged.

## Unreleased — 24 Dec 2026 — 75 permanent marketing campaigns (owner's mandate)
Migration 0099 (marketing_campaigns, marketing_campaign_runs; utm tags on supplier_accounts and consultant_accounts). 0098 is the Facebook/Instagram campaign posts.
- Exactly 75 campaigns with agent, status, next date, dependency and gap. A row can be paused, never deleted.
- Results (emails, posts, replies, confirmed enquiries, quotes, orders, GMV, fees received, sign-ups) are counted from the site's own tables by link tag or email campaign; none can be typed in. Unconfirmed, own-address and synthetic records are left out.
- A01 checks daily: 75 present, each agent running, each ACTIVE campaign has work in the last 14 days, no date passed unnoticed. Recorded work turns READY into ACTIVE and sets the next date.
- A60 morning email: GLOBAL CAMPAIGN PERFORMANCE section. Best and weakest are named only when there is something to rank.
- Supplier and consultant sign-ups keep the link's campaign tag (read from the address, no cookie), also through sign-in.
- Admin API: GET and PATCH /api/admin/marketing/campaigns. "Campaign run" workflow records work done outside the site; public links only, because the logs are public.

## Unreleased — 24 Dec 2026 — Real views of the quote and supplier pages
- Facebook and Instagram get the campaign register's first 8 business posts, one a day 24-31 Dec (migration 0098), each with its own utm_campaign.
Migration 0097 (funnel steps). /rfq/new and /supplier count a view only when a person scrolls, taps, types or keeps the page open and visible for 5 s (EngagedView; known bots and headless browsers are skipped). Admin evidence shows `realViews` (raw beside engaged). The affiliate page uses step affiliate_page_engaged.
## Unreleased — 24 Dec 2026 — Database idle gaps (Neon free plan)
No migration. Nothing runs less often and no agent is paused.
- The self-tick starts on the clock grid (20 s after each 5-minute mark), so the quarter-hour agents start together, not up to 5 minutes late and spread out.
- Page-view counts are written 30 s after each quarter hour instead of every minute (PAGEVIEW_FLUSH_MINUTES, default 15), and at shutdown.
## Unreleased — 24 Dec 2026 — D22l: cleaner addresses, food pitch, focus countries
No migration.
- Crawled addresses: free checks drop placeholders (example@, yourname@, test@), image and file names (logo@2x.png), hashes and long number ids, webmaster/postmaster/hostmaster boxes, site-builder and disposable-mail domains. No paid verification.
- "This email address is not monitored" counts as an automatic reply (Eastland Group NZ, 24 Dec), never a supplier or buyer response.
- General buyer emails: food, grocery, hotel and FMCG buyers with no known need hear about the food lines we source (rice, spices, fresh vegetables, packaged food, FMCG); other companies hear about their own trade, not "anything your business buys". A stated need still leads.
- Every buyer email states only provable facts about us: Shashwatek Innovations Pvt Ltd, its CIN, DPIIT recognition, Lucknow. No invented person; a named sender waits for a real name from the owner.
- A37 buyer search: in AE, SA, QA, OM, KW, BH, KE, BD and IN, half the searches use the owner's market list (Admin demand_focus); the other half (floor) keeps every trade sector and open exploration. Country rotation, caps and other countries unchanged.

## Unreleased — 24 Dec 2026 — Creator applications listed, never counted as replies
No migration.
- A18: an email whose subject is "1 January Reel" (the owner's creator open call, until 28 Dec 6 PM IST) is listed in system_settings.creator_applications (sender, subject, date; never the text, each sender once) and is never logged as a buyer or supplier reply.
- A60 morning email: CREATOR APPLICATIONS line with the total and the last 24 hours by sender.

## Unreleased — 24 Dec 2026 — Affiliate dashboard (owner: "add in dashboard also for affiliate marketers details and clicks generated and payout")
No migration.
- Admin has its own Affiliates tab (moved out of Procurement): totals, clicks today, commission waiting / due / paid per currency, and every affiliate with clicks, last 7 days, last click, sales and payouts. Search, pages of 50, and a Details view (contact, channel, terms, clicks per day, each sale and payout reference).
- /affiliates/me shows clicks per day for 30 days and the date each commission was paid.
- Clicks leave out known bots and requests without a browser name, and are counted by IST day.

## Unreleased — 24 Dec 2026 — BuySense affiliate programme (owner: "add affiliate marketing at our website")
Migration 0095: `affiliate_accounts`, `affiliate_visits_daily`, `affiliate_sales`, `orders.affiliate_code`.
- /affiliates: free sign-up, code and product links at once (`?aff=CODE`, remembered 30 days, latest link wins). /affiliates/me: private results page.
- Commission: on items we sell ourselves and on Petite Forest Studio items; the rates are private. Partner-store items are excluded (Amazon forbids rewarding others for its links; the other networks' sub-network rules are not cleared).
- Order on WhatsApp buttons carry the affiliate's code; the owner records the paid sale in Admin → Affiliates.
- A38 moves commissions to "due" 30 days after payment and voids refunded ones. Nothing is paid by code: the owner pays and marks it paid.
- Referral, consultant and creator terms are unchanged. A refer-a-friend order earns the referral reward, not a commission.

## Unreleased — 24 Dec 2026 — 1 January launch: top bar and launch post (owner approved "100 requirements")
Migration 0094: the launch post for the Facebook Page and Instagram, approved and scheduled for 1 Jan 2027 05:00 UTC (10:30 AM IST); A33 publishes it at its next hourly run (about 11:00 AM IST). Cancel in Admin → Marketing if plans change.
- After Christmas ends (26 Dec 08:00 UTC) the top bar says "Tell us one thing your business needs to buy. We search free →" and links to /rfq/new (utm_campaign=launch-100), instead of "New Year 2027 picks".
- Launch picture served at /launch/launch-1080x1350.png (for LinkedIn) and /launch/launch-100-1080x1350.jpg (JPEG for Instagram).
## Unreleased — 24 Dec 2026 — Owner's Petite Forest Studio products on /our-products
No migration.
- /our-products adds "Handmade at Petite Forest Studio, Lucknow": the 19 distinct items of the owner's catalogue (one duplicate left out), each with the studio's own photo, our price (the studio's price on 24 Dec 2026 plus 10%, rounded up to the next ₹10; owner: "add 10% our margin") and an "Order on WhatsApp" button that starts a chat with the item and price filled in. No link to the studio shop (owner: "Don't show the link").
- Shipping: anywhere in India and abroad (e.g. Nepal); delivery abroad depends on the destination's live-plant import rules, and cost and timing are confirmed on WhatsApp before payment. Prices exclude delivery. No stock or delivery dates are stated. Amazon.in listings unchanged (India only); the footer note applies to them only.

## Unreleased — 24 Dec 2026 — D22k buyer emails follow the evidence (coordinator on the 23 Dec report)
No migration.
- "Asked now" and "won a contract" leads now come FIRST for automatic first emails and may take every slot; general companies get what is left. This replaces the 23 Dec 50/50 split (owner's card needed). In one country these leads may take up to half the day's cap (general stays at a quarter): 50 of 328 waiting asked-now leads were sent on 23 Dec, almost exactly the 51 per-country limit.
- Bounce guard, re-checked on every run over the last 7 days: general first emails are halved above 3% bounces and paused above 5%, and back to full below 3%. Proven leads, follow-ups and replies are not cut. A37's result shows `generalBounceGuard`.
- The daily report's campaign line separates link opt-outs that came within 2 minutes of our email (likely company link scanners) from the rest. They stay suppressed either way.
- Crawler: countries on a holiday hold (US until 2 Jan) are crawled after the working countries, and each Wikidata refill reads twice the pages while a hold is on (23 Dec: 82% of the search was US).
## Unreleased — 24 Dec 2026 — Daily report fixes (owner: "Check" on the 23 Dec report)
Migration 0093: seeds the Admin market list `demand_focus` with the owner's 23 Dec list (rice, spices, fresh vegetables and fruit, FMCG packaged food, halal buffalo meat, hair care, beauty, ayurvedic wellness, machinery, steel, cotton/textiles, pharma, plastics/packaging, paper, moringa/vegetable powders) only if none is set; `business_targets.monthly_revenue_usd` = 0 (December $5,000 target closed); new `gmv_target_2027_01` = 300,000.
- `demandTopics(db, limit, scope)`: scope 'business' (A20, A37, A05, A30, the TEAM CHAIN report line) takes only business RFQs, products named in buyers' replies and the market list. Shop searches, find-it requests, CJ gaps and A63 trend keywords stay in scope 'all' (A25 guides, A20 shop turn). In both, our own side (BuySense, our suppliers and registered supplier companies, Matest Labs) is never a demand topic.
- A60 email: TARGET line (USD 300,000 order value in January 2027, January GMV so far), subject shows GMV against it, REVENUE line no longer shows the closed $5,000. Team signals carry `gmvTarget`; the revenue target only while it is above 0. GMV checkpoint for 2027-01 is USD 300,000 (was 10,000).
- A60 AGENTS block names every agent with a failure in 24 h: failures of runs, whether the latest run still fails, last error.
- A successful Meta call closes open "Meta API blocked" owner actions. A14 raises "A product in the running Meta ad changed" only when ads delivered impressions in the last 3 days, and closes old ones otherwise.
- A18: an auto reply with an ordinary subject is caught by its headers (Auto-Submitted, X-Autoreply, Precedence) or the start of its text, and taken out of the reply counts; replies logged in the last 30 days are re-checked each run and the prospect goes back to "contacted".

## Unreleased — 24 Dec 2026 — Shop checkout opens in Singapore and Canada (owner: "Singapore canada .. go ahead")
Migration 0092: `countries.direct_sales_enabled` on for SG and CA, with an audit row each.
- New `syncCountryOffers()` (packages/db/src/country-offers.ts), run at the start of every A15 run: for each opened country (never US or India), one USD offer per top own product (60 by views), from the supplier's real freight quote to that country and the same margin rule as the US offer. Delivery estimate and ships-from on each offer. No offer when the supplier has no rate, the margin fails, or the price would be above 1.5x the US price (`COUNTRY_OFFER_MAX_PRICE_RATIO`). At most 24 quotes a run; re-quoted after 20 h; 48 h freshness. Supplier cost and stock follow the US offer every run; the country offer closes when the US one does, or when the owner switches the country off. US offers and prices unchanged.
- Shipping policy: "Where we ship", "Delivery cost" and "Duties and taxes" now cover Singapore (S$400 parcels normally free of GST/duty) and Canada (GST/HST, duty and courier fee may be charged on delivery).
- Canadian product pages and checkout show the import-taxes notice before payment (`apps/web/lib/import-notice.ts`).

## Unreleased — 24 Dec 2026 — Guides and business posts follow the team's demand (traffic thread, H6)
No migration.
- A25 picks its guide topic from A24's open Search Console queries first (most impressions), then the shared demand topics, then the hottest category. A guide is still written only from catalogue products; matching products come first, the prompt names the search, and each query used is remembered for 30 days.
- A30's /rfq/new and /business posts add "For example: <up to 3 demand topics>, or anything else your business buys." Trade words only (screened), no names, prices or promises; unchanged when there are no topics.

## Unreleased — 24 Dec 2026 — Agents work as one chain (owner 23 Dec: "all agents work as a team")
No migration.
- Buyer reply → buyer need: when the AI read of a buyer's reply names a product, the buyer's need is saved (need_level 'asked'), so supplier emails, seller matching and the demand topics use it. A reply product also counts in `demandTopics()` like a request.
- Market list → agents: new Admin setting `demand_focus` (GET/PATCH /admin/settings/demand_focus, up to 15 topics). `demandTopics()` lists it after real asks and before A63 keywords. It steers searches only; supplier emails still cite only real requests.
- A20 under PAID_AI_SEARCH=fallback: on odd days its one paid search goes to a demand topic, on even days to countries without a free source. Same cost.
- A01 now checks every link of the chain (`chain.ts`): replies waiting over 24 h, requests without a first answer or a quote, quotes waiting for the owner, reply products without a supplier, unforwarded paid orders. A60's daily email carries the "TEAM CHAIN" lines and the demand topics.
- A05 puts business demand and the quote form first; A51 reports the /rfq/new form (views, starts, posts, errors) over 28 days.

## Unreleased — 23 Dec 2026 — Christmas and New Year sending calendar
No migration.
- D22j Owner 23 Dec ("Start sending us emails from 2nd Jan", "Untill then try other all countries"): automatic buyer and supplier first emails and follow-ups to the US wait until 2 Jan. From 2 Jan, US buyer emails restart slowly, at 20 a day on the weekend, then 60, 100 and 140 a day, then normal, so held follow-ups spread over several days.
- UK, Ireland, Canada, Australia and New Zealand skip only their public holidays and the season's weekends. Countries where Christmas and New Year are public holidays skip those days. Every other allowed country carries on. Discovery searches the working countries first. Caps, exclusions and EU/opt-in holds are unchanged. The A37 result shows `holidayHeld`.

## Unreleased — 23 Dec 2026 — Buyer email audit fixes before follow-ups
No migration.
- D22i 23 Dec audit (467 first emails, 0 replies): the testing offer now goes only to companies that make things; a retailer, wholesaler or distributor is skipped unless it also says it manufactures.
- A company named "... Arms LLC/Inc/Co" (or a gunsmith or armoury) counts as the arms trade, so it is never emailed.
- Public tenders for local services and works (bin emptying, taxis, rewiring, recycling collection, studies, site investigations) are skipped at promotion; goods and equipment tenders stay.
- Before any follow-up, a lead whose first email went to an excluded trade, a testing offer to a non-maker, or a local-service tender is marked not suitable and gets no follow-up (`heldFollowUps` in the A37 result).

## Unreleased — 23 Dec 2026 — Honest welcome email for new suppliers
No migration.
- D22h The owner's own companies got "first buyer matches" emails on registering, but there were 0 buyer requests; the list was only public-source companies, some matched by broad word prefixes ("app" → apparel, "system" → IT hardware, "design" → web design agencies).
- Subject says "open buyer requests" only when a real request matches; otherwise "companies that may need what X sells". The email states "There are no open buyer requests for what you sell right now" when that is true, and says the listed companies have not asked for it.
- Matching uses whole words from categories and catalogue only (not the free-text description) and skips broad words.

## Unreleased — 23 Dec 2026 — Supplier emails lead with real buyer demand
No migration.
- D22g Coordinator 23 Dec (0 supplier sign-ups from ~198 generic "we'd like to sell your products" emails in 7 days): before a supplier's email, A37 looks for open demand that shares a product word with the supplier's categories (broad words like "supply" or "equipment" don't count).
- Requests (a confirmed business RFQ, a public tender still open 3+ days, an "asked now" buyer lead) are worded "A buyer in <country> is asking for <item> now: can you quote?"; a tender says it is a public tender and links the published notice. A contract a buyer just won is a buying sign only: "We're sourcing <item> for <country>: can you quote?" and "No buyer has asked us for a quote yet". Never a buyer's name; "this email is not an order".
- Suppliers with a match go first in the daily queue, inside the same cap and holds; everyone else gets the current email. Run result shows ledWithDemand and openDemand.
- /supplier shows "Open buyer requests right now: N" (requests only, buying signs never counted, tender leads not double-counted); hidden when N is 0. New public GET /supplier/open-requests.

## Unreleased — 23 Dec 2026 — Sales agents in every country (consultant programme)
Migration 0087_partner_agents.
- D22f Owner 23 Dec 09:02 UTC: "are you working on adding sales coordinators / agents in different different countries?" Live check before this change: 0 partner leads and 0 consultant sign-ups since 21 Dec (partner leads only ever came from the paid AI search, off since 22 Dec).
- Admin → Procurement → "Add sales agents": paste agents found by hand (country | company | website | email | page on their own site | up to 3 needs). Each becomes a channel-partner lead for A37, inside the caps and country rules. Rejected: countries we don't email, an email page that isn't on the agent's own site, excluded trades. Skipped: opted-out addresses, anyone already emailed from info@ (owner outbox or outreach log), companies already listed. Audited.
- Admin → Procurement → "Never email again": suppresses an address that replied "stop" to a hand-sent email (those replies aren't matched automatically).
- Partner email names the country and what we're sourcing there right now (the agent's own needs line, else up to 3 open tenders in that country; never a buyer's name). Share of our fee agreed in writing with the founder per deal; no %, targets, exclusivity or employment.
- Free finder: Wikidata companies whose industry is freight forwarding, customs brokerage, logistics, trading, import/export or sales agency are filed as partners (channel_partner), not buyers.

## Unreleased — 23 Dec 2026 — WhatsApp invitation in outreach emails
No migration.
- D22e Owner 23 Dec 07:45 UTC approved a "Chat on WhatsApp" button (+91 9151554418). Buyer, partner/consultant, award, tender and testing emails (buyer footer) and supplier emails (supplier footer) add one line "Prefer WhatsApp? Message us: wa.me link" with the shared prefills (I want to buy / I want to supply), from core `whatsappLink` (WHATSAPP_NUMBER, build thread PR 108). It only invites people to message us; we never send WhatsApp to anyone who hasn't agreed.

## 0.12.42 — 23 Dec 2026 — Posted buyer requirements (open tenders) become "asked now" leads
Migration 0085_open_tenders.
- D22d Owner 23 Dec 07:19 UTC: "focus on getting sales from any products any country". Open tenders that buyers published themselves are collected free from open-licence sources: UK Contracts Finder (OGL v3, daily, last 7 days) and 26 Open Contracting registry publications whose publisher licence allows reuse (CC BY, CC0, PDDL, ODC-By, ODbL, OGL, national open licences) in 17 countries we email (GB, ZM, DO, MD, UY, PY, NG, PE, CA, EC, HN, UG, AR, GT, CL, US, BR, TH, MX), 3 a run, each weekly, read as a capped gzip stream. Not used: UNGM (terms), GeM/CPPP (captcha), undeclared or non-commercial licences, countries we don't email.
- Only tenders still open (closing 3+ days ahead) with the buyer's own procurement email from the notice; portals and free mail skipped; excluded trades skipped. One lead per buyer organisation (need_level 'asked', product = tender title, source link, date). Its email offers to find suppliers and point them to the tender, free; we don't bid and we promise no timing.
- Admin → Procurement shows tenders by source and country; daily report item 14 adds tenders found, countries, trades and leads.
- Live check 23 Dec (sandbox): Contracts Finder tender stage returned 45 notices for the last week, 37 still open 3+ days, 30 with a buyer email. Registry downloads can't be fetched from the test sandbox (host blocked); production fetches them.

## 0.12.41 — 23 Dec 2026 — Contract winners become leads; no country over a quarter of buyer emails
Migration 0084_award_winner_sites.
- D22c Live Admin 23 Dec ~06:00 UTC: 247 contract awards collected (AusTender 217, Contracts Finder 30) but 0 winners became buyer leads, so the 50/50 split had no proven half. Cause: with paid search off, the winner's website came only from Wikidata, which lists large companies, not the small winners. Now, free: if Wikidata has nothing, A37 tries the domains the winner's name suggests (country endings) and accepts one only when the home page names the company and shows the postcode from the award notice (or, with no postcode, has the full name in its title). The email still has to be published on that site. The award's published address is stored (winner_address); winners marked 'no_website' by the Wikidata-only lookup are looked up again.
- Live: 3,740 of 4,385 buyer leads are US (SAM.gov) and 85% of 22 Dec's buyer emails went to the US; partner and testing turns ran ahead of country turns. Now no country gets more than a quarter of the day's first buyer emails (at least 5); the rest go to other countries in turn. Follow-ups are unchanged.

## 0.12.40 — 23 Dec 2026 — No "quotes within 72 hours" promise in outreach
No migration.
- D22b Coordinator 23 Dec 05:05 UTC: no supplier quote has come back on this week's requests, so cold emails can't promise quotes in 72 hours. Every buyer, channel-partner, contract-winner and consultant email and the consultant page and form now use the owner's line: we start searching right away and send what we've found within 24-48 hours; quotes follow as suppliers reply. Supplier quote-request emails no longer mention a 72-hour window.
- Saved buyer campaign texts (set through the owner's workflow) are softened at send time (`honestTiming`), so an old "quotes in 72 hours" subject or lead never goes out.

## 0.12.39 — 23 Dec 2026 — Buyer leads by proof of need; first emails split 50/50
Migration 0083_buyer_need_evidence.
- D22a Owner 23 Dec 04:44 UTC asked whether agents find companies buying now or only general contacts; 04:45 UTC: "Split 50 - 50 / May be some general information get us some deal in sometime". Every buyer lead now carries need_level: 'asked' (the buyer posted a requirement), 'awarded' (it just won a contract and must supply it) or 'general' (a company from open registers), plus need_product, need_quantity, need_source_url and need_seen_on. Contract winners are filled in (also backfilled from contract_awards).
- A37 splits each day's first buyer emails 50/50: proven (asked or awarded) and general, alternating in each run; proven slots nobody can fill go to general, so no sending is lost. Countries keep taking turns in each half; caps, bounce hold and follow-ups unchanged.
- 'Asked now' leads get an email naming the product, quantity, where we saw the requirement and when (campaign 'asked'); contract winners keep the award email.
- Admin → Procurement shows leads, waiting, emailed today and replies by level; the daily report adds item 14 (found, first emails, replies per level, all-time reply rate).
- No source fills 'asked' yet: free open-procurement requirement sources are the next step. Today's proven half is contract winners only.

## 0.12.38 — 23 Dec 2026 — Free business pages; new suppliers hear about buyers within 48 hours
Migration 0082_business_pages.
- D21z Owner 23 Dec 4:24 UTC: "Invite business to get registered with us and having a page for their business". Every verified business that ticks the box gets a free public page at /companies/<slug> (name, type, country, own website, what it sells and buys, where it ships, description, catalogue item names; never the contact name, email or phone). Directory at /companies with search by product and country; pages in the sitemap with Organization JSON-LD; "Request a quote" opens /rfq/new with the product filled in. Registration (/supplier) asks for consent (on by default, switch off any time in the portal) and "what your business buys"; copy says registration and the page are free.
- Owner 23 Dec: "we can find buyers or sellers within 24-48 hours". A40 (hourly) emails each new supplier once: open confirmed RFQs that match what it sells (product, quantity, delivery country only) and likely buyers among the companies we collected (name, country, public website; never the email we found), or "Nothing matching yet. We keep looking". No AI. The owner is emailed at once when a business registers and waits for Verify.
- One line in the existing buyer and supplier outreach emails: registering is free and includes your own business page (no new email stream).
- Tests: api business-pages (consent, verified only, no private fields, withdraw), worker supplier-welcome (matches, no buyer details, nothing-yet, once).

## 0.12.37 — 22 Dec 2026 — Free sources first; paid search only as a fallback
No migration.
- D21y Owner 22 Dec 16:18 UTC: "No paid searched / I need details and agents to work without using credit"; 16:26 UTC: all spending, searches included, at most USD 2 a day until the first order. One switch, env PAID_AI_SEARCH (llm.ts `paidSearchMode`):
  - `fallback` (default): free sources do the work; a paid web search runs only where they found nothing (a buyer reply or RFQ that no collected company fits; A20 only for countries whose free company source is empty). Everything stays inside the daily AI cap.
  - `off`: llmComplete refuses every web search (PaidSearchOffError) except A63 Growth Research (owner's USD 7 a month).
  - `on`: the old routine paid searches (only with the owner's written OK).
- Off unless `on`: A37 buyer, partner and consultant AI discovery; A37 daily growth ideas and weekly creator research; the AI contact lookup and the AI award-winner lookup.
- Free replacements: supplier contact lookup reads the company's own site with the crawler; contract winners get their website from Wikidata (exact name, one official website, no guessing), then the crawler for the email.
- Buyer replies (A18): product words taken by rules; matched against supplier prospects and the open-data companies (Wikidata/SAM/crawler); the owner is emailed the matches or "Nothing we have collected fits". In fallback mode a paid search runs only for a reply nothing fits (max 10 a day). The buyer-search reserve inside the cap applies only while paid search is possible.
- A40 RFQ first answer: verified catalogues and collected suppliers first; a paid web search only when they have nothing (fallback) or first (on).
- A20: reports the free country agents' last 24 hours (countries run, companies found) instead of a daily paid search; in fallback, one paid search a day for countries with no free source.
- Not changed: A25 writing, A63, and the customer-triggered A40 site features (quote analysis, price check, shopping assistant, seller listing writer; owner decides).
- Tests: reply-supplier-search (free match, fallback, off/A63 guard), contract-awards (Wikidata winner site), ai (A20 fallback/off).

## 0.12.36 — 22 Dec 2026 — Country agents
Migration 0081_country_agents.
- D21x Owner 22 Dec 16:09-16:10 UTC: "all countries search all products, not one country per day"; "make each agent for each country, then you don't have to spend so much". One country agent per emailable country (195; table country_agents), sharing A37/A20's code and scheduler:
  - Free first: the Wikidata refill now runs in every 15-minute A37 run (2 pages at :05/:35/:50, 3 at :20; ~216 country turns a day for 194 Wikidata countries; the US uses SAM.gov). Each run takes the countries whose turn is oldest; a country whose first page is empty is marked "none" (no free source). Queue limit 1,500 → 6,000.
  - Paid (inside the existing AI cap): one A20 search now covers 5 countries (same cost), countries without a free source first, each with its own trade-sector turn; a full round of every country is 39 searches instead of 195.
  - Admin → Procurement → Country agents: per country the free source, last run, companies added, sectors covered, companies with email, paid searches and last paid sector.
- Tests: wikidata-worldwide (country agents, 24-hour coverage), outreach (A20 groups).

## 0.12.35 — 22 Dec 2026 — One search scope for every agent search
- D21w Owner 22 Dec 13:46 UTC (repeated): never a 2-3 country search; all products and trades except hazardous ones. Audit of the buyer, supplier and consultant searches:
  - Buyer outreach and A37's buyer/partner/consultant search used a country list stored in settings (a copy made by migration 0073). It now always uses the shared rule OUTREACH_EMAIL_COUNTRIES from @gacp/core; a stored list is ignored.
  - A20 supplier search went round 12 fixed regions (EU and China among them, which we can't email). It now goes round every emailable country, one a day. Kept on purpose: the US dropshipping turn (US shop delivery) and the India exporters turn (India sourcing desk, GMV strategy).
  - The excluded trades (PR 86) were not enforced anywhere. New excludedTrade() in @gacp/core (words and NAICS codes): such companies never become prospects (crawler, Wikidata refill, SAM import) and are never emailed (buyer and supplier streams). Banks stay possible buyers: financial products are excluded as something we source.
- Daily report item 13: countries and trades searched and emailed yesterday, the top country's share, and a WARNING when one country is over half.
- Tests: apps/worker/test/search-scope.int.test.ts.
## 0.12.34 — 22 Dec 2026 — MATEST test groups
- D21v MATEST's main test groups (MATEST via the owner, 22 Dec): destructive, non-destructive, SEM/TEM/XRD, material characterization, electrical and mechanical property testing; other tests on request. /partners/matestlab shows the groups and XRD. Testing emails name the groups that suit each industry, add "Other tests are available on request", and no longer name standards (ASTM/ISO/...). Two new families: ceramics/glass/composites and any manufacturer (general groups). 100 a day, no price or turnaround, unchanged.

## 0.12.33 — 22 Dec 2026 — Worldwide company search
- D21u Every crawled prospect was in the US (live 22 Dec: 2,063 buyers, 1 country). Wikidata, the only free non-US source, added 97 companies ever, all US: its rotation started with the US and drained one country before the next, and the heavy US query timed out (21 of 27 refills in 3 days) or got 403 (5). Now Wikidata skips the US (SAM.gov covers it), takes one 50-row page per country and moves on (3 countries a run), and backs off when the query service asks (429/503 Retry-After, at least 10 min; 403 an hour; timeout 15 min). Collect-only countries (EU, opt-in markets) wait for the lawyer.
- A bad %-escape on a company page ("URI malformed") no longer stops a crawl run.
- The send queue already takes countries in turn; a test now proves a new non-US prospect goes out ahead of the older US queue.
- Tests: apps/worker/test/wikidata-worldwide.int.test.ts.

## 0.12.32 — 22 Dec 2026 — Outreach volume fixes
Migration 0077_mail_limit_requeue.
- D21t Owner target 600 buyer / 200 supplier emails a day; 22 Dec only 18 + 23 went out (live admin, 13:17 UTC: 1,830 buyer and 2,083 supplier prospects waiting with addresses). Root cause: the mail layer stopped all mail at 300 in 24 hours (MAIL_DAILY_LIMIT default) while the Hostinger Business Starter mailbox allows 1,000 (rolling 24 h; new domains refill at about 1,000 a day). Every outreach run hit it after 0-1 emails, marked one prospect "failed" for good and stopped. Default now 1,000; the ramp still keeps 200 of it for replies and site mail.
- A send skipped by that limit now keeps the prospect's turn and stops the run cleanly; migration 0077 gives back the turn of prospects lost that way.
- Emails go out first in each run, from prospects already found; contract awards, Wikidata, the crawler and AI search run after (three runs were cut by restarts today before any email). The :05, :35 and :50 runs now send too (no AI), paced over every 15-minute run 06:00-22:59 UTC. A supplier-stream error no longer stops the buyer stream.
- Bounces (buyer ramp held at 201 by a 4.2% bounce rate): a first email goes only to a domain with a mail server (MX, or A as fallback); dead domains are set aside as not suitable.
- Contract winners: 0 were looked up because A37's daily AI share (USD 0.50) was used by discovery and ideas first. While winners wait, those routine calls leave USD 0.25 of the share for the winner lookup. The total AI cap is unchanged.
- Tests: apps/worker/test/outreach-volume.int.test.ts; worker test setup stubs DNS.

## 0.12.31 — 22 Dec 2026 — Supplier search when a buyer replies
Migration 0076_reply_supplier_search.
- D21s Demand first (owner: every product traded worldwide; a 70-sector daily sweep takes 70 days). When a genuine buyer reply to our outreach names a product, A18 runs one supplier web search for it within minutes (at most 10 a day, up to 3 per 10-minute run), saves the suppliers it saw on their own sites as prospects (discovered_by A18-reply; nothing sent to them or to the buyer) and emails the owner the list. Auto-replies, bounces, opt-outs, suppressed addresses and empty replies never start a search (deterministic, no AI). A reply that names no product costs one short AI call and no search.
- Budget: the AI cap (ai_daily_usd) is not raised and no agent is paused. Each waiting buyer search reserves USD 0.25 inside the cap; routine AI calls stop before the reserve, buyer searches may use it.
- A20's daily sweep takes the sectors where buyers genuinely reply first (each at most once a week), then the normal rotation.
- Test: apps/worker/test/reply-supplier-search.int.test.ts.

## 0.12.30 — 22 Dec 2026 — Every traded product in the search rotation
- D21r Owner 22 Dec ("many companies supply fresh vegetables from India… search all products traded all over the world"). Checked the 56 trade sectors against HS chapters 1 to 97: no sector for live animals (01), plants and flowers (06), coffee/tea/spices on their own (09), cereals and milling (10-11), oilseeds, gums and plant extracts (12-14), animal feed (23), paints and dyes (32), photographic goods (37), printing and books (49), umbrellas, wigs and small accessories (65-67, 96), non-ferrous metals (74-81), watches and musical instruments (91-92), fertilisers and crop protection, frozen/dried/canned produce. 14 sectors added (70 now); "fresh fruit and vegetables" has its own sector. Left out on purpose: arms (93), explosives and fireworks (36), CITES wildlife, furskins (43), tobacco (24), narcotics, radioactive material, financial products (TRADE_SECTORS_EXCLUDED).
- Fix: the buyer search picked the sector by clock hour, but only hours 0, 6 and 9 of each 12 search a sector, so every sector with index 3 mod 4 (14 of 56: chemicals, logistics, plastics, paper, packaging, furniture, tools, beauty, staffing, edible oils, jewellery, herbal, robotics, art) was never searched. It now counts sector turns.
- Fix: A20 supplier discovery, on demand-topic days, only ever ran dropship, manufacturer, wholesaler and print-on-demand; distributors, Indian exporters, software and digital never ran. Each focus now walks every sector on its own counter, so Indian exporters reach fresh fruit and vegetables and every other sector.
- Food sectors search importers, wholesalers, fresh-produce distributors, supermarket chains, food processors and food-service/hotel/restaurant groups.
- Tests: packages/core/test/trade-sectors.test.ts (HS coverage), buyer-outreach and outreach int tests (every sector reached).

## 0.12.29 — 22 Dec 2026 — Testing stream for Matestlab
- D21q Owner 22 Dec ("till now we didn't get any enquiries for matest"). The 19 Dec "product-testing-quotes" campaign never appears in report item 10, which lists only campaigns that sent: it only attached to prospects whose segment or needs shared a word with its segments, and since 21 Dec campaigns have no search turns of their own. Now: up to 100 first emails a day (inside the 600 buyer cap) go to manufacturers whose industry needs testing (metals, plastics/rubber, coatings, electrical/electronic, medical devices, chemicals), naming the tests that fit that industry and asking for the part or material and the standard. Campaign "testing" keeps sends, replies and RFQs separate (item 10); follow-ups stay on testing. Only facts on our own Matestlab page are used.
- Companies already written to by hand from info@ (owner outbox) are excluded from buyer and supplier first emails.
- Test: apps/worker/test/testing-stream.int.test.ts.

## 0.12.28 — 22 Dec 2026 — Companies that win public contracts become buyers
Migration 0075_contract_award_winners.
- D21p Owner 22 Dec ("whoever bids for a tender has to buy from somewhere"; every country except Pakistan). A37 collects recent goods and works awards once a day from UK Contracts Finder (OGL v3), World Bank contract awards in all borrower countries (CC BY 4.0) and AusTender contract notices (CC BY 3.0 AU); services, consultancies, big IT resellers, brands that make the goods themselves and countries we may not email are skipped. A small AI web lookup per run (inside A37's AI share) finds each winner's own site and the email published there (then the free crawler). Winners are emailed first in the buyer stream, once, about their specific contract, with the data source named (licence attribution); campaign "award" keeps their replies separate (report item 10), report item 11 shows the pipeline. Companies already written to by hand from info@ (owner outbox) or by any outreach are never emailed again. The Open Contracting registry (per-publisher terms) is not used yet. Test: apps/worker/test/contract-awards.int.test.ts.

## 0.12.27 — 22 Dec 2026 — Outreach to the whole world except Pakistan
Migration 0073_outreach_worldwide.
- D21o Owner 22 Dec 06:16 UTC ("don't depend on 2-3 countries; explore all over the world except Pakistan"). One policy in @gacp/core `outreach-countries.ts` for buyer outreach, supplier outreach and the crawler:
  - Emailed: 195 countries (was 8 for buyers).
  - Never collected or emailed: Pakistan (owner), and countries under broad trade sanctions (CU, IR, KP, SY, RU, BY, VE, MM, AF).
  - Collected but never emailed: EU/EEA and Switzerland (lawyer first), and markets whose law needs consent even for business email: South Korea, China, Vietnam, South Africa, Israel.
  - Supplier outreach had no country check at all: it now uses the same list; a prospect with no country is emailed only when its site's ending isn't a blocked country's (.de, .pk ...).
  - Spread: A37's search turns go round 51 large markets three hours in four and the rest of the world the fourth (US was every other hour); the send queue no longer puts the US first; the crawler gives every country a turn (the 25,000 SAM.gov US companies filled every run); Wikidata refill keeps 1,500 queued, up to 3 country pages a run.
  - Singapore: subjects of unsolicited commercial email start with "<ADV> " (Spam Control Act).
  - Tests: packages/core/test/outreach-countries.test.ts, worker buyer-outreach, outreach, company-crawler.

## 0.12.26 — 22 Dec 2026 — A18 suppresses bounced outreach addresses
- D21m A18 now hands mailer-daemon/postmaster messages to `recordBounceReport` (up to 100 a run): a permanent failure for one of our outreach recipients adds the address to outreach_suppressions (reason 'bounce'), so it is never emailed again. Returns `bounces` in the run result. Test: apps/worker/test/idle.int.test.ts.

## 0.12.25 — 22 Dec 2026 — More addresses a day, real industry names, bounce handling
Migration 0072_a37_crawl_quarter_hour.
- D21m Owner 22 Dec (21 Dec report: 737 fresh addresses, below the 1,000/day floor; the hourly A37 run crawled only ~90 sites an hour): A37 also runs at :05, :35 and :50 for the free company crawler only (no AI, no emails); the :20 run is unchanged. On our own server (the in-process self-tick), not GitHub Actions: GitHub's terms allow hosted runners only for building, testing and deploying the software. Rows are claimed via checked_at so overlapping runs never crawl the same site.
- D21m Emails and the report name real industries: SAM's "NAICS 332710, CA" becomes "fabricated metal products" (NAICS 2022 subsector words); "general manufacturing" dropped when something specific exists. Report item 12 counts buyer industries from what they do, and no longer counts NAICS codes as supplier items (the 367 was inflated).
- D21m `recordBounceReport(db, source)`: a mailer-daemon delivery report with a permanent failure suppresses that outreach address (temporary 4.x.x delays ignored). A18 calls it once the build thread's imapflow loader fix is in (A18 is also what reads outreach replies, so "0 responses" in the 21 Dec report is not reliable until then). The unsubscribe link in every email works without A18.
- D21n Owner 22 Dec ("apply 1 and 2 first"): "Are you overpaying?" on /rfq/analyse (main button on /business and /rfq/new). One quote or invoice, pasted or PDF; AI only reads the lines; a saving is shown only where a real active catalogue offer in the same currency is cheaper; every line has one click to /rfq/new pre-filled with product, quantity and the price to beat.

## 0.12.24 — 21 Dec 2026 — Personalised outreach emails
No migration.
- D21l Owner 21 Dec 16:28 UTC (no results yet; generic copy kills replies): buyer first emails and follow-ups name what that company buys, found on its own site (subject "Supplier quotes for <item> within 72 hours", opener "We understand <company> buys <items>"). Companies found by the crawler, where we only know what they do, get "Cutting purchasing costs for <their industry> companies". Supplier emails name their own products in the subject ("Wholesale enquiry: your <products>"). Generic wording only when nothing is known.
- D21l Owner 21 Dec 16:36 UTC ("think creatively, deliver sales"): A/B test on buyer emails. Half the companies (fixed per company, kept on the follow-up) get "Send us one invoice: within 72 hours we find it cheaper or confirm you pay a fair price, free"; the other half get the named-items pilot. Variant stored in outreach_log.campaign (ab-items / ab-invoice), so replies, opt-outs and RFQs per variant show in report item 10 and Admin campaign stats.
- D21l Demand first: sellers matched to a real confirmed RFQ get "Buyer enquiry: quote needed for <item>" asking for price, MOQ and delivery, instead of the generic supplier invite.

## 0.12.23 — 21 Dec 2026 — Consultants and partners contacted every day
No migration.
- D21k Owner 21 Dec 13:27 UTC ("who is contacting them to send us requirements"): A37 searches channel partners (import and sales consultants, customs brokers, freight forwarders, sales agents, sourcing agents, trading houses, procurement consultancies, export-import advisers) every 4th hour, every day (03/07/11/15/19/23 UTC; was every 4th day). Up to 150 first emails a day to partners go ahead of buyers inside the 600/day buyer stream, each with the consultant-programme invite (send us your clients' requirements, /partners/consultants). Run result shows partnerFirstEmails24h.

## 0.12.22 — 21 Dec 2026 — Maximum outreach every day
Migration 0068_max_outreach.
- D21j Owner 21 Dec 12:52-12:59 UTC: "daily max emails should go now", "buyers 600 now and suppliers 200". Buyer stream (incl. partners and consultants) sends up to 600 a day and the supplier stream up to 200 a day from today (was 75 +5/day ramp, ceiling 250); any ramp hold cleared; hard ceiling 600. Emails go every day 06-22 UTC (weekends included). Mailbox reserve for replies and site emails 200 of Hostinger's 1,000/24h; mailboxRoom still stops outreach before the limit. Auto-holds on bounces >3%, complaints >0.1% and throttling unchanged.
- D21j Owner: "at least 1000 fresh emails a day ... don't stop collecting". A37 buyer discovery now runs every hour whatever the send queue (only sending is capped); crawler checks up to 300 company sites an hour, 16 at a time (was 120/8). Daily report item 12 shows fresh published addresses found yesterday against the 1,000/day floor and flags BELOW FLOOR.
- D21j Owner: "buyers can be our sellers ... when we get any their product enquiry we will contact them". Buyer prospects record what they make or sell (`buyer_prospects.sells`). New A37 step `matchSellersToRfqs`: each confirmed business RFQ (last 30 days, once) finds up to 5 buyers whose `sells` match it and adds them as supplier prospects (`discovered_by = 'A37-rfq-match'`), sent first in the supplier stream. Buyers are never pitched as sellers without a matching enquiry; suppressed and not-suitable addresses are skipped.

## 0.12.21 — 21 Dec 2026 — Every trade and item (owner standing rule)
No migration.
- D21i OWNER STANDING RULE 21 Dec 12:42 UTC: agents search buyers and suppliers of every trade and item bought and sold anywhere (machinery, raw materials, goods, software, AI agents, services); no fixed product list. New `TRADE_SECTORS` in @gacp/core: 56 sectors covering every HS goods section plus software, AI, IT and service trades.
- D21i A37 buyer search: every hour a different trade sector (replaces the seven fixed categories), alternating with real demand topics and open exploration; campaigns no longer get their own search turn. Default buyer email offers sourcing for "anything your business buys" (goods, machinery, raw materials, software, AI tools or services). Size filter USD 50M-2B dropped (larger buyers first).
- D21i A20 supplier search: one trade sector a day (pairing rotates with the supplier kind); supplier emails invite them to list anything they sell.
- D21i Daily report PROCUREMENT item 12 "Search breadth (all trades)": industries and distinct items among new buyers, distinct items among new suppliers.

## 0.12.20 — 21 Dec 2026 — "Registering as" at sign-up
Migration 0067_account_registering_as.
- D21h Owner 21 Dec 12:09 UTC: /account/signup asks "I'm registering as": customer, business buyer, supplier or service provider, or sales/import consultant (?as= preselects). Stored in users.registered_as and shown in /account/me. After the email code, business buyers go to /rfq/new, suppliers to /supplier, consultants to /partners/consultants, customers where they were going (an explicit ?next= still wins).

## 0.12.19 — 21 Dec 2026 — Sales and import consultant programme
Migration 0066_consultants.
- D21g Owner 21 Dec 11:33 UTC: consultants worldwide send their clients' RFQs and import needs. Free sign-up at /partners/consultants (terms version 2026-12-21, owner card "Agreed per deal, no %": no fixed percentage; each share agreed in writing per deal out of BuySense's fee, client never pays more, no targets or exclusivity, payouts approved by the founder). Sign-up gives a code and a link /rfq/new?ref=CODE; RFQs with the code are linked (shopping_requests.consultant_id; rejected/suspended codes ignored).
- D21g Owner 21 Dec 11:44 UTC: consultants without a formal RFQ send the requirement as plain text (POST /consultants/requirement, form on the same page): goes to the support inbox for A41, linked to the consultant (customer_enquiries.consultant_id), acknowledgement only to the consultant's registered email, 20 a day.
- D21g Admin → Procurement → Consultants: list with linked RFQs and requirements, Verify (note required) / Reject; owner action per new consultant; welcome and verified emails (kind consultant_notice, 72-hour wording).
- D21g A37 partner outreach now targets import consultants, customs brokers, freight forwarders, independent sales agents and export-import advisers too, and invites them to the programme instead of asking for a call.
- RFQ confirmation email no longer promises "about 20 minutes"; 72 hours is the only time promise.

## 0.12.18 — 21 Dec 2026 — Contact discovery first
No migration.
- D21f GMV strategy thread 21 Dec: outreach is starved of addresses (49 published emails from 55,293 companies, 26 buyers contacted). The crawler now follows the company's own contact, about, procurement, supplier/vendor and "work with us" links from its home page (e.g. /pages/contact-us), then the usual paths; up to 6 pages per site, same rules (own site, robots.txt, no-harvest notices, role addresses with mail servers).
- D21f Daily report item 11 "Contact pipeline": companies crawled yesterday, share with a published email (yesterday and all time), queue left, buyers contacted yesterday and addresses waiting, with STARVED when fewer than one day of the ramp is waiting.

## 0.12.17 — 21 Dec 2026 — No fixed products or services (owner: "for going to 1 billion we cant stop on some products only")
No migration.
- D21e Owner 21 Dec 09:36 UTC: agents explore any product or service and find buyers and suppliers for it. Demand topics (apps/worker/src/handlers/demand-topics.ts) come from real asks: site searches with 0-2 results, RFQs and "find it for me" requests (30 days), and product gaps A62 could not find at CJ (services and B2B items).
- D21e A37's hourly AI buyer search rotates: a campaign short of prospects, a real demand topic, and open exploration (the search picks any product or service businesses are buying now; the prospect is filed under that product). Within A37's AI share as before.
- D21e A20 supplier discovery: every other day searches suppliers (or service providers) of a demand topic in the day's region or India; the other days' category lists are now examples, not limits.
- D21e Free crawler: Wikidata companies in any industry (buyers filed under their own industry); SAM.gov import takes any private sector as buyers (not government, schools or management consultancies). No-EU, published-address, opt-out and cap rules unchanged.

## 0.12.16 — 21 Dec 2026 — Crawler companies turn into emails (owner: "30000 companies but buyer emails only 20-22")
No migration.
- D21d Live data 21 Dec: 30,000 companies in the crawler, all SAM.gov suppliers (0 buyers); 29,957 never crawled (43 checked, 13 emails); Wikidata added 0 ("unreachable" on every run); A37 ran about once a day because A57 budget-paused it for the whole day after its first run's AI spend, which also stopped the free crawler and the emails.
- D21d Fixes: A57 no longer budget-pauses A37; A37 checks its own AI share before every AI call (contact lookups, discovery, ideas, research) so only the AI steps stop at the limit. The free crawler runs on every hourly run (not only when AI discovery is due), 8 sites in parallel (up to 120 a run, 1 page a second per site, robots.txt as before), buyers and suppliers taking turns. Wikidata queries get 55 s (they were cut off at 8 s) and smaller pages.
- D21d SAM.gov import: buyers added (shops, grocery and health stores, restaurants/cafes for packaging, IT services for hardware, builders for MRO) and the workflow takes role=buyer to import buyers only.

## 0.12.15 — 21 Dec 2026 — Supplier terms with no percentage: fees agreed project by project
Migration 0065.
- D21c Owner 21 Dec: "no % in contract ... project to project or business to business basis". New supplier terms version 2026-12-21: the fee section names no percentage; BuySense's fee is agreed in writing for each request (stated on the RFQ before quoting) or each business deal (signed order form or email). All other clauses unchanged word for word. The 2027-01-01 version (fixed 1.5%/2%/3%) is withdrawn; nobody could accept it before 1 Jan.
- D21c Admin → Procurement: verifying a supplier needs no fee; the old RFQ % (max 1%) / Business % (max 2%) form is replaced by an optional "fee agreed for a business deal" (0.5% to 10%, written reference required). Database limits widened to the same 0.5% to 10% guard rails (migration 0065).
- D21c Supplier portal: suppliers on an older version are offered the new terms to accept; until they do, they keep their version.

## 0.12.14 — 21 Dec 2026 — Buyer discovery around the clock
Migration 0064.
- D21b Owner standing rule (16 Dec): all agents work 24/7. A37 now runs every hour, every day. Buyer discovery (free crawler + campaign AI search) runs around the clock; emails still go out only on weekdays 06:00-22:59 UTC (business hours in the target countries), as before.
- D21b A37's AI discovery has its own daily share of the shared AI budget (A37_DISCOVERY_DAILY_USD, default USD 0.60 of the 1.50 daily cap) so round-the-clock searching never starves the other agents. When the share is used, the run result says so.

## 0.12.13 — 21 Dec 2026 — Buyer discovery feeds the campaigns (paper, testing, packaging)
No migration.
- D21a Live data 21 Dec: 22 buyer prospects in total, all US, 20 sends in 7 days, 0 under any campaign. Causes: (1) the free crawler (SAM, US only) found buyers most runs, so the AI search that targets campaigns was skipped; (2) crawler prospects carry our seven category names, never a campaign's free-text segment, so none matched a campaign; (3) the AI search asked only for USD 50M-2B companies and dropped every find whose site wasn't among the few search-result URLs.
- D21a Fixes: a live campaign with fewer than 10 waiting prospects gets its own AI search every hourly run (rotating country/segment), even when the crawler found buyers; campaign searches look for importers, distributors, wholesalers, manufacturers and retailers that buy the product (any size); a prospect joins a campaign on a shared product word (e.g. "paper"); an AI-reported email is accepted when we fetch the company's own page and see the address there (stronger than the old search-result check, which remains as a fallback). Discovery errors (e.g. the daily AI budget) now show in the A37 run result.

## 0.12.12 — 19 Dec 2026 — Shorter outreach: what we do for you, what we need from you
No migration.
- D19s Owner 19 Dec 21:20 UTC: no verification clause; 72 hours is the one time promise (no "20 minutes"). Owner 21:10 UTC: a clean message, no download, saying in a few lines what we do for them and what we want from them. Buyer and supplier first emails now lead with one bold line, then "What we do for you" and "What we need from you" lists, one button and "or just reply". Emails are inline HTML + plain text (multipart/alternative); nothing is attached (checked with nodemailer's stream transport).

## 0.12.11 — 19 Dec 2026 — Formatted HTML emails (owner: plain text gets no replies)
No migration.
- D19r Every email the site sends now goes as formatted HTML (BuySense header, short paragraphs with gaps, bold key points, bullet/numbered lists, one clear button, small grey footer with signature, address and opt-out) with a clean plain-text fallback (packages/db/src/email-html.ts, used by sendMail). Templates write plain text with light markup: **bold**, [[Button|https://url]], `--` before the footer.
- D19r Buyer and supplier outreach templates rewritten for scanning: highlights on the offer, "Send your request (free)" / "Register as a supplier (free)" buttons. Wording, honesty lines, opt-out and postal address unchanged.

## 0.12.10 — 19 Dec 2026 — "Send email from info@" (owner: all emails from info@buysense)
Migration 0063.
- D19q Owner-requested one-to-one emails (named contact, up to 5 cc) are queued by the Actions workflow "Send email from info@" (scripts/send-owner-email.mjs) into owner_outbox and sent by the site mailer from info@buysense.online within the hour (A36, every day). Opted-out recipients are skipped; the mailer's daily limit applies; queued sends are audited. Mailer now supports cc. First use: Paper Arizona invite to the founder, cc their published address.

## 0.12.9 — 19 Dec 2026 — Supplier verification easy to find; supplier emails from info@; owner-named suppliers with off-domain emails
No migration.
- D19p Admin → Procurement: "Registered suppliers" is now the first section, with a "waiting for verification" count and clear buttons (Verify and email them / Reject / Suspend). Owner 19 Dec: "no option on website to confirm the supplier".
- D19p Supplier emails from the site's own address (info@buysense.online): a thank-you email on registration ("We will verify your company and get back to you"), and a fuller "verified" email with next steps.
- D19p Add supplier workflow: an email that is not on the company's domain (e.g. Paper Arizona publishes only a Gmail address) is accepted only with source_url, an https page on the company's own site, and the run checks the address is really shown there. The invite then goes from info@buysense.online through A37 with the usual caps and opt-out.

## 0.12.8 — 19 Dec 2026 — "Buyer campaign" workflow (daily tactics without the admin browser)
No migration.
- D19o scripts/set-buyer-campaign.mjs + Actions workflow "Buyer campaign": add, replace (same id) or remove one buyer email campaign in system_settings.buyer_campaigns. Same rules as the admin endpoint: only buyer-outreach countries (no EU), no links, subject 5–80 and lead 40–700 characters, at most 6 campaigns. It changes only the subject and opening of first emails, inside the existing cap, ramp, opt-out and suppression rules. Audited as buyer_campaigns_set by 'workflow'. First use: q1-office-it-refresh, 21 Dec – 4 Jan (daily tactic 19 Dec).

## 0.12.7 — 18 Dec 2026 — Matestlab testing services partner page
No migration.
- New /partners and /partners/matestlab: Matestlab Inc. (Claymont, DE) as BuySense's testing services partner (owner confirmed on 18 Dec that Matestlab agreed to be named a partner and to logo use). All services from Matestlab's capability deck and write-up: materials testing, product testing, failure analysis, custom research and synthesis, techniques, DT/NDT, industries, how it works, turnaround, NDAs. Figures labelled as Matestlab's own published figures.
- "Request a testing quote" on the page posts a normal BuySense RFQ (RfqForm takes optional defaultProduct/defaultDetails).
- Homepage band after Business, compact card on /rfq/new, footer links (Partners; Testing services), sitemap entries. Logo at /partners/matestlab-logo.png, social image /partners/matestlab-buysense-partner.png.

## 0.12.6 — 18 Dec 2026 — BuySense fee set per RFQ; supplier form: country dropdowns, Excel/PDF catalogues, thank-you
Migrations 0061, 0062.
- D19m Fee per RFQ (owner card 18 Dec "Yes, fee set per RFQ"): new supplier terms version 2026-12-18 (and 2027-01-01) state the RFQ commission on each request (0.5%–10% of order value excl. tax and shipping) before suppliers quote. Quoting accepts that fee; it is stored on the quote and never added or raised afterwards (the owner can only lower it once quotes exist). Admin → Procurement → "Open RFQs: BuySense fee"; owner action per RFQ without a fee; RFQ alerts only for RFQs with a fee for suppliers on the new terms. Suppliers who accepted 2026-12-17 keep 1% until they accept a newer version. Business commission unchanged (1.5%; 2% from 1 Jan for new agreements).
- D19n Supplier form (owner 18 Dec): Country is a searchable dropdown of every country by name; "Countries you ship to" is a searchable multi-select with regions (Europe, EU, North America, Gulf, South-East Asia, South Asia, Australia/NZ); empty = worldwide. API accepts only real ISO codes, up to 250.
- D19n Catalogue upload accepts Excel .xlsx (read in the browser, same columns as CSV) as well as CSV. PDF and old .xls files are stored for the team (not parsed automatically, and the page says so): owner action, Admin → Procurement → "Catalogue files from suppliers" to download and mark added/not added; the supplier sees the status.
- D19n After registering, suppliers see "Thank you for registering… We will verify your company and get back to you at <email>".
## 0.12.5 — 18 Dec 2026 — Admin → Directory: every supplier, customer, business and lead in one place (owner 18 Dec)
No migration.
- D20 New Admin tab "Directory": counts for each division (Shop, Business, AI, RFQ, API), each figure opens the records behind it. Lists: customers (accounts + guest buyers, paid orders and spend), newsletter, affiliate programmes found, business RFQs, business buyer leads, AI shopping requests / Price Watches, registered suppliers, supplier leads, companies in the crawler (SAM.gov/Wikidata), API developers, early-access sign-ups.
- Search, filters (status, country, kind/role/source/division), 50 per page, CSV export (max 20,000 rows, formula-safe). Clicking a row shows every field plus linked data: outreach emails sent and replies, supplier quotes and catalogue, orders and saved addresses, API usage.
- Read-only (GET /admin/directory/*, admin + MFA). Synthetic orders and quotes excluded; suppliers and staff are not counted as customers. Opening a record or exporting a list is written to the audit log.

## 0.12.4 — 18 Dec 2026 — SAM import fix, testing-lab invites, owner-named suppliers (MATEST Labs)
No migration.
- SAM supplier import: the SAM.gov download is a zip inside a zip, so the first live run (18 Dec 08:35 UTC) downloaded 150 MB but read 0 rows. The workflow now unpacks both levels, and the script fails if it reads nothing instead of recording zeros.
- A37 supplier invite for service providers (categories with testing, inspection, certification, laboratory): it invites them to register as a service supplier and quote for buyers' testing work, with no wholesale or dropship questions and no partner claim.
- D19l Owner-named supplier: scripts/add-supplier.mjs + workflow "Add supplier" (Actions → Run workflow). Requires the email the company publishes on its own website (same domain), https, no EU/EEA, and skips addresses that opted out. The supplier goes to the front of the A37 invite queue (same caps, opt-out and follow-up rules) and is audited. Owner 18 Dec: MATEST Labs (matestlabs.com, product testing).

## 0.12.3 — 18 Dec 2026 — More free supplier sources: SAM.gov import + supplier price-list links (owner 18 Dec: "other ways to get suppliers")
Migration 0060.
- D19j SAM.gov import: scripts/sam-import.mjs + workflow "SAM supplier import" (monthly, 8th, 14:00 UTC; manual run). Reads the free PUBLIC monthly entity extract (US federal registrations, public data) and adds manufacturers/wholesalers (NAICS 31–33, 42) as suppliers and home/gift retailers as buyers to company_candidates (source 'sam'), with the company's own website, never a contact from SAM. The existing own-site crawler then reads published business emails only (robots.txt, no EU). Skips .gov/.mil/.edu and social/site-builder hosts, dedupes by host, max 30,000 a run. Waits for the owner's free SAM.gov public API key (OWNER_ACTIONS 9.1).
- Crawler takes turns between sources (SAM, Wikidata) so neither crowds out the other; partner_prospects.source_url points to the public SAM entity page or Wikidata item as evidence.
- D19k Supplier price-list link: suppliers can link a CSV price list on their own site (or a published Google Sheet) in the portal. Read now, then daily by A37 (even while outreach emails are paused): same columns and checks as the upload, https only, public hosts only (no IPs/local network, every redirect checked, max 3), 2 MB, 15 s, HTML pages refused with a hint. Admin → Procurement → Suppliers shows the link and last result; shop-listed suppliers' shop items follow the new prices.
- Catalogue CSV parsing moved to @gacp/db (supplier-catalog.ts) so the upload and the daily link use the same rules. Admin → Procurement shows company sources (SAM.gov / Wikidata counts, last SAM import).

## 0.12.2
- Extension 0.2.2: manifest description shortened to 106 chars (Chrome Web Store limit 132; upload was rejected at 143). Test checks name/short_name/description limits.

## 0.12.1 — 18 Dec 2026 — Extension works on any website; research request when there is no comparison (owner 18 Dec)
No migration.
- Extension 0.2.1: runs on any shopping site (panel on pages with schema.org/Open Graph product data, tuned readers for the big stores), popup "Compare this page" for any page (activeTab), delivery country from the domain ending. Comparisons only for close matches (60%+ of the product's key words).
- No close match: the product goes to the product agents (POST /api/catalog/research → product_gaps, A62 hourly, shopper-asked items first) and the panel shows the expected time (48 h, RESEARCH_EXPECTED_HOURS), a "check later" link and "email me when it is compared" (Price Watch).

## 0.12.0 — 18 Dec 2026 — Price Watch, total delivered cost, widgets, browser extension, AI platform pack (owner 18 Dec)
Migration 0059.
- Product pages: "Total delivered" column (item + known delivery), offers sorted by total delivered cost; unknown delivery stays "on store site".
- BuySense Price Watch at /watch: product, maximum price, preferred brand, delivery country, 30/60/90 days. Same double opt-in requests A40 checks hourly (one email a day max, new matches only, one-click stop); brand filter; source (site/watch/extension/widget/api) stored for channel stats.
- Free embeddable widgets (/widgets builder, /widget.js loader, /embed/*): price comparison, product comparison, product picks (deterministic, no AI cost), budget calculator, supplier quotation (landed cost) calculator, Price Watch sign-up. Only /embed pages may be framed; no cookies on host sites; links open BuySense in a new tab with utm_source=widget.
- Browser extension (MV3, extension/): panel on Amazon/Walmart/Best Buy/Target/eBay/Flipkart/Etsy product pages with similar BuySense offers, recorded low/high, alternatives, total-cost link and Price Watch. Talks only to buysense.online; never alters store links. Zip at /downloads/buysense-extension.zip, install page /extension (store listings await owner accounts).
- AI platforms: MCP tool create_price_watch and POST /v1/watches; /openapi.json; JS SDK /sdk/buysense.mjs; n8n templates (daily price check, RFQ from webhook, compare quotes); /developers/integrations (Claude, ChatGPT connector or GPT Action, ERP).
- Privacy policy draft: Price Watch, extension and widget paragraphs.

## 0.9.18 — 18 Dec 2026 — Buyer email campaigns (daily tactic from the GMV strategy thread)
Migration 0058.
- Short campaigns change only the subject and opening paragraph of first buyer emails for matching prospects; cap, countries (no EU), published addresses, opt-out and the single follow-up stay. Matching prospects are emailed first; discovery searches campaign segments every other hour.
- 18–24 Dec: "Planning 2027 sourcing? India quotes in 72 hours" (US/UK/CA apparel, textile and home goods buyers, India desk first) and "Renewing packaging in January? Compare 3 quotes first" (packaging buyers).
- Each send is tagged; sends, replies, opt-outs and confirmed RFQs from the same company domain are counted per campaign (Admin → Procurement, daily report item 10). Admin can set new campaigns without a deploy (PUT /api/admin/procurement/buyer-campaigns, audited).

## 0.9.17 — 17 Dec 2026 — Supplier terms version 2027-01-01 (owner "Approve all", $1B GMV plan s1b)
No migration.
- New supplier terms version for suppliers who accept from 1 Jan 2027: RFQ 1.5%, Business 2% (1.5–2% by agreement), India sourcing desk 3% (new fee, 1.5–3% by agreement), savings share 15%. Negotiated rates never go below the founder's 1.5% floor. All other clauses are word for word the same.
- Suppliers keep the version they accepted (no forced re-acceptance); fees are checked against the fee schedule of that version. Version 2027-01-01 is readable in advance at /supplier/terms?version=2027-01-01; the portal shows it as upcoming and switches on 1 Jan.
- One fee per order still holds, now across RFQ, Business and India desk. /pricing lists both schedules. Admin rate setting follows the supplier's version.

## 0.9.16 — 17 Dec 2026 — Free company finder, mailbox split, suppliers as buyers (owner 17:49–17:58 UTC)
Migrations 0056, 0057.
- Free company-contact pipeline (no AI cost; never scraped, leaked or bought lists): companies come from Wikidata open data (name, official website, country, industry) across ~40 non-EU countries; a polite crawler (BuySenseBot, robots.txt respected, 1 page/second, max 4 pages) reads the company's own home/contact/about pages, keeps role addresses on its own domain (procurement@, sales@, info@ …), checks MX records, and skips sites that ask not to collect addresses. Buyers → buyer outreach, manufacturers/wholesalers/distributors → supplier outreach, with any catalogue or price-list link stored. Paid AI discovery only tops up when the crawl finds nothing. Table `company_candidates`; counts in Admin → Procurement.
- 20-minute RFQ answer also lists matching suppliers from our own database (not verified, ask for a quote).
- Mailbox split (Hostinger 1,000/day): buyers up to 250, suppliers up to 250, 250 kept for replies. Both streams warm up 75 from 18 Dec, +5 a day, and hold automatically on >3% bounces, >0.1% complaints or throttling.
- Supplier emails now also offer sourcing for the supplier's own inputs (one combined email; a company is never emailed as both).

## 0.9.15 — 17 Dec 2026 — RFQ first answer in 20 minutes + buyer email ramp to 400/day (owner directions 17:34 and 17:39 UTC)
Migrations 0054, 0055.
- A40 answers every confirmed RFQ within about 20 minutes (confirmation queues an A40 run; the site ticks every 5 minutes): 2-3 candidate suppliers, verified BuySense suppliers' catalogue items first, then suppliers from one web search (kept only if their page was in the search results). Prices as shown on public pages; landed cost only as an estimate when shipping is known. Labelled "indicative, not yet verified quotes"; web suppliers marked "not verified by BuySense", never called partners. If nothing is found, the buyer gets an honest "we're working on it". Stored in `rfq_first_answers` with minutes taken.
- Pilot email, partner email and RFQ confirmation email now say: first options within about 20 minutes, verified quotes to follow (aim 3+ within 72 h).
- Buyer email ramp: 75 a day from 18 Dec, +5 a day, up to 400 (owner range 300-500; hard ceiling 500). Holds automatically and raises an urgent owner action if 7-day bounces pass 3%, spam complaints pass 0.1% (a "spam/abuse" reply counts) or the mail server throttles. Keeps 100 of the mailbox's 1,000 messages/24 h for order emails. "Resume ramp" in Admin → Procurement. Discovery asks for up to 20 companies per search.

## 0.9.14 — 17 Dec 2026 — $1B GMV strategy, divisions part (owner-approved plan, sections 3–5)
Migration 0053.
- Buyer outreach (A37): companies with about USD 50M–2B revenue in 7 categories (packaging, MRO/industrial, electronics parts, textiles/apparel, home and gift retail, IT hardware, solar/electrical); US every other hour, then GB, CA, AU, AE, SG (no EU); US prospects sent first. Still 25/day.
- New buyer email: free sourcing pilot (one RFQ, we aim for 3+ verified quotes by landed cost within 72 h, free for the buyer) and the India sourcing desk. Every 4th day the focus is channel partners (sourcing agents, procurement consultancies, trading houses) with a partnership email asking for a 20-minute call (`buyer_prospects.audience`).
- Supplier discovery (A20): distributor, manufacturer and wholesaler searches target the same 7 categories; India export manufacturers get their own turn.
- GMV log: an RFQ order counts as GMV only after the owner records a purchase order, invoice or supplier confirmation with its reference (Admin → Procurement, audited). Daily report GMV uses it.

## 0.9.13 — 17 Dec 2026 — High-ticket B2B buyer focus + GMV in the daily report (owner $1B GMV goal)
- Owner direction: USD 1B of orders (GMV) through BuySense in a year at about 1%, from 10–20 high-value clients. A37 buyer discovery now targets mid-sized and large private companies and procurement firms (12 segments: procurement outsourcing, facility management, contractors, hotel groups, hospital groups, manufacturers, 3PL, distributors, IT integrators, retail chains, property, school groups). Same 8 non-EU countries, 25/day cap, approved email and safeguards; no government bodies.
- Fix shipped earlier today (PR 34): A37 supplier contact lookup and buyer discovery had too small an output budget and found nothing; budget raised, empty results now logged with the stop reason, failed lookups retried (migration 0052).
- A60 8:30 AM email, PROCUREMENT item 11: GMV yesterday and last 365 days by currency, split shop/RFQ, with progress to the USD 1B goal. GMV = paid shop orders net of processed refunds + RFQ orders the buyer paid (goods, shipping, tax, fees, net of refunds). Never revenue; synthetic, cancelled and unpaid rows never count.

## 0.9.12 — 17 Dec 2026 — Division revenue view (owner monetization plan; finance split with item 15)
Migration 0051.
- View `division_revenue_monthly` (month, source, currency_code, revenue, expected, transactions). An RFQ commission is revenue only after the buyer paid, the order was delivered and the 30-day return window closed, net of refunds (`rfq_commission`). Until then it is shown as `rfq_commission_expected` and never counted. Cancelled and synthetic (`is_synthetic`) rows never count. Subscriptions and API tiers will be added when a paid plan goes live with founder approval.
- Admin → Procurement → "Agreed RFQ orders and commission": the owner records buyer paid, delivered, refund or cancelled (audited; nothing moves money). GET /api/admin/divisions/revenue.

## 0.11.0 — 17 Dec 2026 — Purchasing intelligence step 1: "Buy now or wait?" (owner direction 17 Dec)
- New deterministic `buyTiming` in `packages/core/src/buy-timing.ts`: compares today's lowest live price with the daily lows we recorded over the last 90 days (price history stores changes only, so each offer's price is carried forward; delisted offers stop counting after they were last seen). Verdicts: good price (at or within 2% of the low), typical, high (10%+ above the median), or "still learning" under 14 days of data. Never a forecast, never uses commission.
- Product page: verdict chip under the price and a "Buy now or wait?" box above the price history, with a price-alert path for "high".
- API v1 `GET /v1/products/:slug` and MCP `get_product` return `buyTiming`, so AI assistants can answer "should I buy now?" from real data.
- Tests: 9 core unit tests; developer integration test checks `buyTiming` on the API.
## 0.10.5 — 17 Dec 2026 — Category pages show every product (owner: "612 products but only a few")
- Cause: category pages showed only the first 24 products with no next page, and in a market with no local offers (India) only one page of 24 from other countries. The categories list also counted every size and colour as a separate product, while the shop shows them as one card.
- Fix: category and search pages page through everything (Previous / Next, "Showing 25–48 of N"); subcategory chips (Bags, Watches, Jewellery…) now filter the list; in a market with no local offers the page pages through other countries' offers. Category counts now count cards (product families), so the number matches what shoppers can page through. Audit 160/160 on staging.

## 0.10.4 — 17 Dec 2026 — Categorisation rules v4 (R10) + India home empty state
- The v3 re-check left the cat-paw mug in Office furniture because that category is no longer active, and the rules skipped products sitting in categories they can't see. It also put "Jersey+Shorts" football kits into Fashion accessories (one point for "shorts").
- v4: a product in an inactive or top-level category can be moved on title evidence. A product also moves when another category clearly beats its current one (2+ title points ahead), not only when the current one scores 0. Multi-word phrases ("home kit", "power bank") count double. Sports equipment gets home/away/third/training kit phrases. CATEGORY_RULES_VERSION = 4 starts one more pass.
- Home page in India: where the "Top picks" list was empty ("No products with offers for IN yet"), it now links to our own bonsai and terrarium products on Amazon.in (/our-products) and to Find it for me.

## 0.10.3 — 17 Dec 2026 — Phone homepage: products in the first screen (owner item 14)
On phones the hero is shorter (no badge, lead or trust row; two example chips), the utility line is one short line (seasonal link stays on larger screens and lower on the page), and a swipeable "Top picks" row of the same ranked products sits right under the search, so items show in the first screen. Audit 160/160 on desktop and phone.

## 0.10.2 — 17 Dec 2026 — Categorisation rules v3 (R10)
The v2 re-check moved football shirts into Home entertainment because the feed category "Sports & Entertainment" matched the word "entertainment". v3: broad feed words (sports, entertainment) never decide; Sports equipment (jersey, soccer, football…) and Home entertainment (tv, projector…) get their own words; the re-check moves a product only on evidence in its own title and ignores feed text when judging its current category, so the jerseys move to Sports equipment on the next A10 run. Examples now show "from → to".

## 0.9.11 — 17 Dec 2026 — Supplier terms (owner item 8) and buyer outreach (owner item 6)
Migrations 0049, 0050.
- Supplier terms approved by the founder on 17 Dec ("Approve with defaults"): published at /supplier/terms (text in `packages/core/src/supplier-terms.ts`, version 2026-12-17). RFQ 1.0% and Business 1.5% standard commission, only on completed orders, one fee per order, invoiced monthly after the 30-day return window, due in 15 days; dropship terms (price hold, 2-day dispatch, 30-day returns, payment within 7 days of delivery); 12-month non-circumvention; 30 days' notice; Indian law, Lucknow courts.
- Suppliers accept the current version in the portal (stored with version, time and user; audited). Quoting and shop listing need it. A new terms version means accepting again.
- Admin → Procurement → Registered suppliers: terms status, and an agreed rate per supplier (RFQ 0.5–1%, Business 1–2%) that needs a note saying where the written agreement is (audited).
- When a buyer proceeds with a quote, the expected commission (rate, amount, agreement reference) is stored on the quote and shown in the owner action. It is not revenue until the order is paid, delivered and past the return window.
- Buyer outreach (owner card 17 Dec 11:21 UTC, "Yes, 25 a day"): A37 finds businesses (offices, shops, clinics, schools, hotels, restaurants, workshops, gyms) in US, CA, GB, AU, NZ, IN, AE, SG (no EU) with a contact email on their own website (one web search per hour at most, only sites that appeared in the search results), and emails up to 25 a day about the free RFQ and quote tools. One follow-up after 7 days; any reply, opt-out or bounce stops it; shared suppression list; postal address and List-Unsubscribe in every email. Separate cap, counts and Pause button in Admin → Procurement.

## 0.9.10 — 17 Dec 2026 — RFQ alerts for verified suppliers (owner item 4)
Migration 0048.
- A40 now emails each verified portal supplier at most one digest a day of new confirmed business RFQs (last 7 days) that match what it sells (categories or catalogue words) and where it ships. Never includes the buyer's email, company or budget; suppliers quote through /supplier. RFQs they already quoted on are left out.
- Suppliers switch alerts on or off in the portal (PUT /api/supplier/alerts).

## 0.9.9 — 17 Dec 2026 — Pricing plan, step 1 (owner monetization plan, 17 Dec 11:07 UTC)
- `packages/core/src/monetization.ts`: every plan and price from the owner's plan (AI free/Pro $2.99/Premium $5.99/Business AI $9.99; Business tools $9.99; RFQ supplier dashboard $4.99 and analysis $2.99; API Free 1,000/month, Starter $4.99/10k, Professional $14.99/50k, Business $49.99/200k, Enterprise custom), commission ranges (Business 1–2%, RFQ 0.5–1%, savings 5%) and `transactionFee()`: at most one fee per transaction (savings fee replaces commission; RFQ before Business; never both), only with a written agreement and only inside the approved ranges.
- Paid plans are `planned` (not charged) until the founder approves each one; approved ids go in system_settings.pricing_live. Nothing in this release takes a payment.
- Public `/pricing` page (GET /api/pricing): free plans, planned paid plans clearly marked "Planned, not charged yet", commission rules, affiliate disclosure, "tell me when it opens" list. Linked in the footer and sitemap.
- API beta allowance (1,000 calls a day per key) is unchanged until a change is announced.
- A61 raises a pricing review every 30 days with real numbers (AI cost, API calls, plan waiting list, RFQs, verified suppliers); it never changes a price.

## 0.9.8 — 17 Dec 2026 — US domestic fulfilment suppliers in the shop (owner item 10)
Migration 0047.
- A verified portal supplier's US-stocked items can be sold in the shop as dropship offers. The owner switches it on per supplier in Admin → Procurement → Registered suppliers and must say where the supplier's written dropship agreement is (binding: owner only; audited).
- Only items that ship from the US, priced in USD, with the supplier's own per-unit US shipping cost (new optional CSV column `us_shipping`) and minimum order 1 qualify. They go through the normal feed importer → A10 category → A15 price from cost → A09 publish; nothing is listed at a guessed price.
- Every catalogue re-upload re-syncs: cost and stock follow, removed or no-longer-qualifying items go stale and leave the shop. Switching off, suspending or rejecting the supplier withdraws all their items.
- A42 "place the order" owner actions now say which supplier and SKU to order, and the portal supplier's email. Orders are still placed by the owner; nothing is ordered or paid automatically.
- Supplier portal explains `us_shipping` and shows when their US items are in the shop.

## 0.9.7 — 17 Dec 2026 — Suppliers worldwide (owner 17 Dec 10:57 UTC: target buyers and suppliers all over the world)
Migration 0046.
- A20 supplier discovery rotates through 12 regions (US, UK/Ireland, EU, India, China/HK/Taiwan, Southeast Asia, Canada, Australia/NZ, Middle East, Latin America, Japan/Korea, Africa) and 7 kinds; every kind/region pair comes up within 84 days. US dropship stays US-based (US shop delivery, owner item 10). Prospects record their home country.
- A37 outreach: countries take turns so every region gets mail; runs 06:20–22:20 UTC on weekdays (Asia afternoon, Europe, US) instead of US hours only. Cap unchanged (25 → 50 → 75).
- Email: non-US suppliers get the worldwide version (same honest template, asks which countries they ship to, including the US). US suppliers keep the approved US wording.
- Shop checkout stays US-only; buyer outreach waits for the owner's decision (item 6).

## 0.9.6 — 17 Dec 2026 — Quotation PDF upload and comparison export (owner item 12, capability 12)
- /rfq/analyse: each quote has an "Upload PDF" button. The file (max 5 MB, 20 pages) goes to the new `POST /api/rfq/extract-pdf` (raw application/pdf body), which reads only the PDF's text layer with `unpdf` (eval off, nothing stored, no AI) and returns it into the quote box so the buyer can check and correct it before comparing. Scanned/photo PDFs, password-protected or broken files and non-PDFs get a plain message instead of a guess.
- Result export: "Download CSV" (ranked rows, all numbers, reasons and warnings; cells starting with = + - @ are neutralised for spreadsheets) and "Print or save as PDF" (the input form is hidden in print).
- Division texts updated to say upload + export.

## 0.9.5 — 17 Dec 2026 — Independent API and MCP testing (owner item 9, D17)
- New integration test `apps/api/test/mcp-client.int.test.ts` drives the MCP server with the official MCP TypeScript SDK client (`@modelcontextprotocol/sdk`, dev dependency) over real HTTP, the way Claude Desktop or any other MCP client connects: initialize, tools/list (4 tools), search_products, get_product, compare_quotes, error result for an unknown product, and refusal without a key. It also checks the REST API over HTTP (rate-limit headers, input errors, 401 without a key).
- New `apps/api/scripts/api-smoke.mjs`: a standalone check of the live API and MCP server that uses nothing but HTTP and the SDK client. Without a key it checks that everything refuses (401); with `BUYSENSE_API_KEY` (created by the owner at /developers/keys) it runs search, product detail, quote comparison and the MCP tools. The integration test runs this same script against a test server, so the script itself is tested.

## 0.10.1 — 17 Dec 2026 — Product categorisation fix (A10 rules v2, R10)
Owner rectification checklist: products were landing in the wrong category (a mug under Office furniture, a wallet under Women's clothing, curtains under Home entertainment, a pet hair glove under Hair care).
- `categoriseProduct()` in @gacp/core (category-keywords.ts): whole-word matching only; generic category-name words (home, office, women, men, fashion…) never decide; gender words are no longer clothing keywords; pet items are scoped to Pet Products only when the title says the item is for an animal (a "cat paw mug" stays a mug); pet grooming has its own words.
- A10 uses it for new imports and, once per rules version (`CATEGORY_RULES_VERSION` = 2), re-checks already-categorised products 500 a run. A product moves only when the new rules find nothing for its current category and a match elsewhere; a later manual change is not overridden. Progress in system_settings `category_recheck`; A10's result lists moved count and examples.

## 0.9.4 — 17 Dec 2026 — Supplier outreach by A37 (D15)
Owner decisions 17 Dec: OK to email prospective suppliers after seeing the template; 50-75 a day from info@buysense.online. Migration 0045.
- A37 runs hourly on weekdays 14:20–22:20 UTC (US business hours) and sends a share of the day's cap each run. Cap ramps 25 → 50 → 75 (every 2 days) to protect the new domain; never above 75. Settings in system_settings.supplier_outreach; Admin → Procurement → Supplier outreach shows numbers and a Pause/Resume switch.
- The approved template, written by code (no AI): honest "new early-stage business", no commitment, link to /supplier, opt-out link + List-Unsubscribe header, company postal address (CAN-SPAM). Up to 2 follow-ups at 5 and 12 days.
- Only business addresses published on the supplier's own site, on the same domain (free-mail and role addresses like noreply/privacy/hr refused). A20 now records them with the page URL; A37 looks up missing ones for up to 8 prospects per run (one web-search call).
- Stops: any reply (A18 logs it from the inbox, prospect → replied), "stop"/"unsubscribe" subject, the opt-out link (/api/outreach/stop, HMAC-signed), or a rejected address. Suppressed addresses are never emailed again.
- A37's weekly blog/creator research still runs once a week (Tuesday evening UTC) and only lists ideas for the owner.

## 0.10.0 — 17 Dec 2026 — Frontend redesign (R1–R8)
Owner brief (17 Dec): premium AI-first shopping and procurement site, from the owner's concept image. No feature, URL, agent, payment flow or SEO page removed.
- R1 Design system: deep navy + teal + white + soft grey, Manrope (display) + Inter, shared classes in globals.css (buttons, cards, chips, badges, tables), own line-icon set (components/ui/Icon.tsx). BuySense logo unchanged.
- R2 Header and nav: one sticky header (logo, Shop, Business, AI assistant, Get quotes, Developers "Soon", search, account, market), mobile menu, slim utility line with the affiliate disclosure. The separate division bar is folded into the main nav. Checkout gets its own minimal header and footer.
- R3 Homepage: navy hero with the AI purchase search and examples, six entry tiles (Shop, Business, Ask AI, Get quotes, For sellers → /supplier, Developers), divisions, photo category cards, top picks for the visitor's country ranked by verified value (in stock, recently checked price, known delivery, real clicks; never commission), one deduplicated "under $25" row, business band (Request quotations, Become a supplier).
- R4 Search: synonyms and plurals (cups → mug, earbuds → headphones…), all-words first then any-word fallback, `sort=recommended`.
- R5 AI assistant: chat-style answer, "Best match within budget" / "Lowest price" cards, side-by-side table (price, budget fit, seller, delivery, stock, checked time), store price table; when nothing matches it says so and offers "Find it for me". Nothing invented.
- R6 Business/RFQ: division pages split "Available now" from "Coming next"; RFQ form down to 4 required fields with the rest optional, then a progress view; quote analyser restyled. Links to /supplier and My RFQs (/account/rfqs).
- R7 Product pages: supplier titles and descriptions rewritten from the listing itself (cleanTitle/cleanDescription in @gacp/core: drops HTML, logistics notes, keyword stuffing; pulls "Key: value" specs into the table), gallery, buy box with price, stock, seller, shipping, delivery, returns, real offer comparison, alternatives. No reviews, badges or discounts added.
- R8 Checkout: two columns (form, sticky order summary with total, shipping, taxes, expected delivery), numbered steps, address autocomplete; PayPal flow and payload unchanged.
- Audit: scripts/audit-site.mjs (Playwright) checks every page found (up to 150) on desktop and phone: status, JS errors, image alt text, one h1, sideways scroll, forms, searches and the checkout journey (submits only against a sandbox/test PayPal).
## 0.9.3 — 17 Dec 2026 — BuySense API and MCP server, free beta (D17)
Phase C of the owner's procurement mandate. Migration 0044 (api_keys, api_usage_daily).
- /developers/keys: a signed-in BuySense account creates up to 3 keys (bsk_live_…, shown once, stored as SHA-256), sees usage, revokes.
- Free beta limits per key: 1,000 calls a day, 60 a minute (HTTP 429 over the limit, X-RateLimit headers). Every call is metered per key, day and endpoint for future usage pricing (owner's decision; nothing is charged).
- REST API v1 at /api/v1: GET products (search, lowest live offer), GET products/{slug} (all offers), POST quotes/compare (deterministic total cost), POST rfqs (buyer confirms by email, same as /rfq/new), GET usage. Ranked by relevance then price; commission is never an input; synthetic products excluded.
- MCP server at /api/mcp (JSON-RPC 2.0 over HTTP POST, protocol 2025-06-18, Bearer key): tools search_products, get_product, compare_quotes (read-only) and create_rfq (sends the user a confirmation email). No tool buys, pays or refunds.
- /developers/docs (REST + MCP config examples, beta terms); API division now shows Beta. Admin → Procurement shows API keys and usage.

## 0.9.2 — 17 Dec 2026 — Supplier portal and buyer quote comparison (D16)
Phase B of the owner's procurement mandate. Migration 0041 (supplier_accounts, supplier_catalog_items, rfq_quotes; email kinds supplier_notice, rfq_quote).
- /supplier: a supplier signs in with a normal BuySense account, registers the company (terms checkbox), and waits for the owner to verify it. Registration creates an owner action; a matching partner prospect moves to "applied".
- Catalogue CSV upload (sku, title, unit_price, currency + optional category, moq, lead_days, stock, ships_from, url; 1,000 rows a file, all-or-nothing with row errors). Stored for review only; nothing is published to the shop.
- Verified suppliers see open, confirmed business RFQs for their delivery countries (never the buyer's email, company or budget) and send one quote each (update or withdraw). The buyer is emailed on the first quote from each supplier.
- /account/rfqs: the buyer's own RFQs with supplier quotes ranked by total cost (compareQuotes), suppliers shown as "Supplier A, B…" until the buyer chooses one. "Proceed" is not a purchase: it closes the RFQ, tells the supplier it is not an order yet, and creates an owner action (agreement) to confirm terms and commission and send a PayPal request. No code charges or pays anyone.
- Admin → Procurement → Registered suppliers: Verify (needs a note of what was checked), Reject or Suspend; the supplier is emailed.
- Daily report PROCUREMENT lines now include supplier registrations, verifications, supplier quotes, buyer choices and suppliers waiting for verification.
- Not yet: emailing verified suppliers about new RFQs, publishing supplier catalogues to the shop, written commission terms (owner).

## 0.9.1 — 17 Dec 2026 — Procurement platform, Phase A (D11–D14)
Owner "Autonomous CEO" mandate (17 Dec): AI procurement platform, US-first partner discovery, revenue first, weekly experiments, daily report items. Audit and plan: https://claude.ai/artifact/9BjW9QGxR9L9kskdF28zSU
- D11 Partner pipeline (migration 0040 partner_prospects + outreach_log): A20 now runs daily 07:00 UTC, rotates focus (dropship, distributor, manufacturer, wholesaler, software, print-on-demand, digital), keeps only suppliers whose site appeared in its web-search sources, US first. A16 adds affiliate programme candidates. Status prospect → contacted → replied → applied → approved; "approved" needs evidence and is set by the owner only. Nothing is shown publicly as a partner.
- D12 BuySense priced quotes on business RFQs (business_quotes): A40 matches confirmed business RFQs to our own in-stock offers in the same currency within the buyer's max price, only with a known supplier cost and positive margin. Each quote is a draft and an owner action; the buyer is emailed only after the owner presses Approve in Admin → Procurement (kind business_quote). Payment stays the existing PayPal flow; no LLM sets prices or charges.
- D13 Weekly experiments (experiments table, 3 seeded): A61 measures each one from real data hourly; when a week ends it asks the owner to keep, kill or extend.
- D14 Daily 8:30 AM report gets a PROCUREMENT section with the 10 mandate items (qualified suppliers, contacted/responses, approved partnerships, business customers, RFQs and quotes, completed transactions, revenue/costs/contribution margin, blockers, founder approvals, next-day priorities).
- Admin → Procurement tab: quotes (approve/decline), prospects (status + evidence), experiments (keep/kill/extend), division demand.
- Not yet: supplier outreach emails (A37 waits for the owner to OK the template; max 20/day, opt-out, 2 follow-ups), supplier accounts/portal, public API.

## 0.9.0 — 17 Dec 2026 — BuySense divisions, Phase 1
Owner: five divisions (Shop, Business, AI, RFQ, API) "which customers can identify" plus 15 capabilities; plan approved on a card 17 Dec 1:46 PM IST.
- Division bar above the header on every page (Shop · Business · AI · RFQ · API, current one highlighted), homepage strip "Five ways to buy with BuySense", footer column, sitemap entries.
- Landing pages /business, /ai, /rfq, /developers from one config (`DIVISIONS` in @gacp/core): every feature carries Live / Beta / Early access / In development; each page says how that division earns money. All 15 capabilities are mapped (test).
- Early access lists (POST /divisions/early-access, table division_waitlist, migration 0039). Nothing charged, no date promised. Admin: GET /admin/divisions/summary.
- RFQ (/rfq/new, POST /rfq): business request with quantity, max unit price, deadline; stored as a business shopping request (A40 hourly matches, A62 finds missing products), copied to the support inbox for A41; double opt-in.
- AI quotation analysis (/rfq/analyse, POST /rfq/analyse): the LLM only reads 2–5 pasted quotes into numbers; `compareQuotes()` does the arithmetic, deadline check and ranking, never converts currencies. Shares the A40 daily AI cap. Quotes are not stored.
- Budget planner (/ai/budget, POST /ai/budget-plan): no AI; cheapest real offer per item incl. stated shipping, filled in priority order; misses logged to search_history for A62.
- Cheaper alternatives on product pages (GET /catalog/products/:slug/alternatives): same category, same currency, shares a product word, cheaper.
- Not built (Early access, need partners/legal/billing): group buying, savings-based fee, AI negotiation, recurring orders, multi-supplier cart, personal agent (Pro), public API.

## 0.8.1 — 17 Dec 2026 — Google AdSense site ownership
Owner: "yes add that in google ad sense" (buysense.online in the owner's existing AdSense account, publisher pub-7626800676408061).
- /ads.txt: `google.com, pub-7626800676408061, DIRECT, f08c7922ca5dc8fd`.
- `<meta name="google-adsense-account" content="ca-pub-7626800676408061">` on every page (env ADSENSE_ACCOUNT overrides).
- Verification only: no AdSense ad script is loaded, so no ads show on any page (product pages stay clean). Showing ads later is a separate, opt-in change after Google approves the site.

## 0.8.0 — 17 Dec 2026 — AI shopping agents for shoppers and sellers (S12, S8, S19)
Owner: "Add these in our website to interact more users" (universal AI shopping agent, AI sales agent for every seller, AI purchasing agent) and "if we don't have that product which users search, one agent should search the product and give them to product agent to add that and also inform customer".
- /assistant is now the AI shopping agent: table of real store-by-store prices (cheapest incl. delivery first) for the top matches via GET /assistant/compare, plus "Find it for me".
- "Find it for me" (AI purchasing agent): need + budget + email, double opt-in (POST /requests, /requests/confirm, /requests/stop). A40 runs hourly and emails only new real catalogue matches under budget, max once a day, for 30 days. It never buys or pays; every email says so. Migration 0032 (shopping_requests, email kinds request_confirm/request_match, A40 schedule hourly).
- A62 Product Finder (new agent, 62 in total): demand from searches with no results and unmatched requests → CJdropshipping catalogue search (listV2, US warehouse) → items whose name has every wanted word, max 2 per keyword and 20 a day, added to My Products → A06 imports them through the usual quality/pricing gates → A40 emails the shoppers who asked. product_gaps table; gives up after 3 tries (then the owner's daily list from A07 still names it).
- /sell "AI sales assistant for every seller": free AI listing writer (POST /sellers/listing-draft, seller's facts only, shared A40 daily cap) and seller application (POST /sellers/apply → support inbox, A41). Seller catalogue and seller support chat are shown as "In development".
- Site-wide "Ask AI" button, homepage "Let AI do the shopping legwork" strip, "Find it for me" on empty search results, Sell links in header and footer, /sell in sitemap.

## 0.7.7 — 17 Dec 2026 — Buyer accounts: sign-up, email-code login, forgot password, dashboard (S18.1)
Owner: "make a login page and buyer dashboard. In login email otp required and forgot password should be there and also if new user they can make their profile".
- /account/signup: name, email, country, optional phone, password (8+), optional deals emails. The account is created only after the 6-digit code emailed to the buyer is entered; details wait encrypted until then.
- /account/login: email + password, then a 6-digit email code every time. /account/forgot: email code, then a new password; all other sessions end and a "password changed" email is sent.
- /account dashboard: overview, orders (matched to the verified email, including orders placed before sign-up; tracking links), profile, saved addresses (encrypted, default address), price alerts (stop), rewards (referral link, vouchers), change password, delete account.
- Header shows "Sign in" / "My account"; footer link; /account kept out of search engines (robots + noindex). Privacy and cookie policy updated.
- Security: codes stored only as an HMAC, 10-min expiry, 5 tries, 60 s resend wait, 6 codes per email per hour, 120 per hour site-wide, 10/min/IP; 10 wrong passwords lock an email for 15 min; no account discovery (same answers for unknown emails); buyer sessions use their own cookie (`bsid`) and session kind and never pass admin checks; staff accounts cannot use buyer login or reset.
- Migration 0031 (users.phone/email_verified_at, sessions.kind, email_otps, buyer_addresses, email kinds account_code/account_notice). New API controller apps/api/src/account.controller.ts; 19 integration tests.
- Needs SMTP (already live). Without SMTP the forms say codes can't be sent; nothing is faked.

## 0.7.6 — 16 Dec 2026 — Products first, categories in one line (S4/S5 storefront)
Owner: "when we click at any category no products are showing"; "make categories in dropdown in one liner"; "customers can see the products in front page ... like in amazon or flipkart".
- Found live: 12 of 18 categories had no products (sports, auto, pet, office, industrial, AI, SaaS, digital, education, travel, services, garden, hobbies).
- New GET /catalog/categories: active-product counts per top-level category (all markets and the visitor's market).
- Site-wide one-line category bar under the header: only categories with products, scrolls sideways on phones, plus an "All categories" dropdown with counts.
- Home: slim hero, 16 top picks first (2 per row on phones), then other-country offers, Christmas, own products; the big category grid is gone.
- Category page with no products: short note, links to stocked categories and "Popular right now" products instead of an empty box. /categories sorted by product count, empty ones marked "coming soon".

## 0.7.5 — 15 Dec 2026 — Security hardening (S27)
Owner: "check for this type of threats in future and secure the website" (after the 134-click automated burst of 14 Dec).
### Added
- Site shield in front of every page, API call and /go link (apps/server/shield.mjs): security headers on pages (HSTS, nosniff, referrer policy, CSP frame-ancestors/base-uri/object-src, COOP); scanner probes such as /.env, /.git, /wp-admin and *.php get a fast 404 and are logged; 5 probes in 10 minutes block that source for an hour; 300 requests/min/IP flood ceiling. Health checks, static assets and the site's own renders are exempt; private/proxy addresses are never blocked. SHIELD_ENFORCE=false switches blocking off.
- Brute-force protection: login and 2FA 10/min/IP; 10 wrong passwords in 15 min lock the account for 15 min from any IP; 5 wrong 2FA codes end the session; unknown emails take as long as known ones (no account discovery by timing).
- Email-abuse limits: contact, alerts, newsletter and referral forms 5/min/IP; site-wide ceiling of 60 confirmation emails/hour. Public /consent accepts opt-outs only (opt-in needs the emailed link).
- security_events table and affiliate_clicks.ip_hash (migration 0027): IPs only as a keyed hash, kept 90 days.
- A55 now hourly: counts probes, blocks, rate-limit hits, failed logins/2FA, lockouts; marks click bursts (20+/hour from one source) as bot clicks; raises owner actions only for sign-in attacks (critical), bursts and heavy scanning. Admin endpoint /api/admin/security/summary.
- Dependabot (weekly npm and Actions updates) and a weekly `pnpm audit --prod --audit-level high` CI job.

## 0.7.4 — 15 Dec 2026 — Visitor counting and click quality
### Fixed
- The site never counted visits: the first-party tracker endpoint existed but no page called it. Now the server counts every browser page request by day, page, source (utm, Google, Facebook, Pinterest, direct…) and country, cookie-free and without IP or identifier, bots and assets excluded (page_views_daily, migration 0025). Admin → Overview shows visits, page views and top sources; A61 weekly visits and product views and A07 signals use these counts.
- Opt-in analytics banner (Allow / No thanks); detailed page views are sent only after "Allow".
- Clicks to shops: /go now records bot/link-checker user agents and our own admin sessions (migration 0026) and metrics count only shopper clicks (browser, not admin, from a BuySense page). Admin endpoint /api/admin/clicks/quality breaks down all clicks by reason, hour, referrer and user agent.

## 0.7.3 — 15 Dec 2026 — $5,000 December revenue target, agents around the clock
### Added
- Owner target (15 Dec): USD 5,000 revenue in December. business_targets.monthly_revenue_usd = 5000 and table monthly_targets (migration 0022). A61 now runs hourly and records revenue = affiliate commission (pending + approved, not reversed) + gross margin on paid direct orders; merchant GMV is never counted. It shows the daily pace needed, the last-7-day run rate and a projection in Admin → Growth, and puts the honest pace first in the owner's daily suggestions.
- Ad budget Rs 150/day (owner, 15 Dec, set in Admin budgets). A39 drafts and approved-but-not-launched ads follow the current cap.
- In-process self-tick: the web process runs due agents every SELF_TICK_MINUTES (default 5) besides the cron call, so agents keep working when the external cron stops (ticks stopped 07:30–11:00 UTC on 15 Dec). SELF_TICK=false turns it off.
- A39 daily ad report: clicks, link clicks, impressions and CPC from Meta insights stored next to spend (ad_spend_daily) and shown in Admin → Marketing.
- Social caps raised within platform norms: Facebook 3, Instagram 3, Pinterest 10 a day; A30 picks 3 products a day by default.
- Team signals (owner: "see what is working in market daily ... pass information to each other"): A07 runs every 6 hours (migration 0023) and writes one shared record of what works for US shoppers from real data (clicks to shops, product views, site search, feed price drops, new feed products, Search Console). It hands the record to A06 (import), A61 (homepage featuring boost), A30 (posts lean to those categories) and A25 (next guide topic), and lists searches with no results for the owner (CJ imports only My Favorites).
- A30 posts the newest guide, Christmas/New Year collection or article page once a day (from the sitemap and articles table, title and og:image from the page itself). Approved posts the cap could not fit within 36 hours expire so fresher ones go out.

### Fixed
- Bogus "−99%" deals: A61 ignores price history in another currency and drops above 80% (unit mix-ups such as cents vs dollars); migration 0024 clears stored ones, so A30 and the homepage can't promote them.
- A30 picks products with an offer in DEFAULT_MARKET (US) first; other markets only when none are left (Portuguese-language items were being posted to the US audience).
- Facebook Page posts failed with Meta (#200) because the system-user token was used directly. Posts now use the Page token from GET /{page}?fields=access_token (cached 1 h); recent posts that failed for this reason are retried once. If Meta returns no Page token, an urgent owner action explains which permissions to add.
- A39 Christmas ad: drafted even when no US partner gift with an image exists yet, using the brand image and the /christmas/gifts-under-50 page.
- Tick concurrency now uses a lease row instead of a session advisory lock (Neon's PgBouncer transaction mode can leak session locks).

## 0.7.2 — 15 Dec 2026 — Owner decisions A17 and A38; startup lock fix
### Added
- A17 Affiliate Registration (owner: "yes .. if you can handle more revenue"): joins up to 5 US/worldwide Admitad programmes a day through Admitad's official attach API (scope manage_advcampaigns, separate token). Skips programmes that forbid social-network traffic or publish no traffic rules. Awin, CJ, impact.com and Amazon have no join API, so A16 keeps listing them for the owner. Off with AUTOMATIC_APPLICATIONS_ENABLED=false; AUTO_APPLY_DAILY_MAX.
- A38 Referral reward (owner: "suggest and apply keeping our margins in mind"): friend gets 5% off a first direct-sale order (max $5); referrer gets a 5% voucher (max $5) 30 days after the friend's order is paid if not refunded/cancelled/disputed; vouchers valid 180 days, unused value kept. Every discount is capped so no line goes below offers.min_price (no minimum price = no discount); affiliate items excluded. Discount is sent to PayPal in the amount breakdown. /refer page emails the link (code never shown on screen); ?ref= links remembered 30 days. Migration 0021 (referral_codes, referral_rewards, vouchers, orders discount columns, setting referral_terms).
- Christmas push for the first US sale (1d36636): until CHRISTMAS_PROMO_UNTIL (default 23 Dec) A30 posts US partner gifts under $50 (Amazon US, then Awin; no dropship without delivery dates) plus one /christmas collection post a day; A39 drafts one US traffic ad to /christmas/gifts-under-50 for approval.
### Fixed
- Startup stuck in phase "migrations" after the 15 Dec redeploy: Neon's pooled endpoint left the session advisory lock behind. Migrations now use the direct endpoint (DATABASE_URL_UNPOOLED or host without -pooler) and end a lock held by a backend idle for 60 s (1ef6899).

## 0.7.1 — 15 Dec 2026 — Idle agents started (owner request)
### Added
- A08 Competitor Research: competitive position from partner offers for the same product and real price drops (no scraping); A09 now scores it (was always 0). Migration 0018.
- A13 Product Image Management: checks image links (Range GET), removes dead ones, fills alt text. No object storage needed.
- A16 Affiliate Discovery: US programmes not yet joined, from the Awin and Admitad APIs, listed as one daily owner action. Suggestions only; the owner joins.
- A18 Affiliate Approval Monitor: reads sender/subject of new emails in info@buysense.online over Hostinger IMAP (same login as SMTP) and raises owner actions for partner approvals, declines and requests. Nothing changes automatically.
- A24 Keyword Research and A28 Search Performance on the Google Search Console API (service account; migration 0019): daily clicks/impressions, sitemap kept submitted, page-two and low-CTR queries.
- Daily product video (owner: one vidIQ video a day): A30 reads content/videos.json and makes Facebook video + Instagram Reel posts ("Video made with AI"); A33 publishes Reels once Meta has processed them. YouTube (A32) and LinkedIn (A35) off by owner decision.
- AI layer on the owner's Anthropic key (packages/db llm.ts: Claude Opus 5.5 with server-side refusal fallback, hard daily cap budgets.ai_daily_usd, cost per call in agent_costs). A25 daily buying guide from catalogue facts only → A26 check → published at /articles/<slug> and in the sitemap; A40 assistant answers on /assistant from retrieved products only (daily cap); A20 suppliers and A37 partners weekly web research with sources, owner action only. Migration 0020.
- 56 of 61 agents now have real handlers; A17, A38 wait on owner decisions; A31/A32/A35 off by owner decision.

## 0.7.0 — 14 Dec 2026 — Growth Agent and marketing agents (owner request)
### Added
- A61 Growth Agent (61 agents now): weekly targets from real data (last week +15%, or a first milestone), progress in Admin → Growth; real price-drop deals from price_history; homepage picks (`featured_rank`, max 4 per category, never commission); weak listings; queues A27/A23/A10/A15; daily suggestions owner action.
- Marketing with approval: A30 drafts social posts (with affiliate disclosure), A33 Facebook/Instagram and A34 Pinterest publish only approved posts within a daily cap, A36 weekly email to double-opt-in subscribers (footer sign-up, one-click unsubscribe), A39 Meta traffic ads within the owner budget `paid_ads_daily_inr` = Rs 100 (hourly spend check pauses at 95% of the cap; INR accounts only). Admin → Marketing to approve, edit, reject, stop.
- Migration 0012_growth_marketing.
### Changed
- Social posts publish automatically (owner decision 14 Dec, setting `social_auto_publish`, switch in Admin → Marketing; migration 0017). Kept: keyword re-screen, affiliate disclosure, caps Facebook 2 / Instagram 2 / Pinterest 5 per day. Ads and email still need approval. A30 runs every 4 hours (one batch a day).
### Fixed
- Product pages reach the sitemap: A23 runs hourly and right after A09 publishes (migration 0016); indexable = live, image, priced offer, real content; sitemap refreshes every 15 min.
- When a market has fewer than 8 products, home and category pages add a clearly labelled "From partner stores in other countries" section (store country shown on each card). CJ imports 25 products per run (migration 0015).
- Product cards show the product image; feeds take the first https image column (Awin `aw_image_url` when `merchant_image_url` is http), images fill in as feeds re-import.
- Home, categories and search show offers for the visitor's market (selector cookie, default US) instead of every market's offers (UK £ items were shown under "US · USD").
- **Product pages and home search 404/empty on Hostinger**: page renders called 127.0.0.1:PORT, which the host's listener does not serve. The server now opens its own loopback listener for renders (fallback: the public URL); the render token alone exempts them from the rate limit.
- Product pages: a failed server-render API call is retried uncached; recent failures and a live probe at `/api/admin/diagnostics/ssr?slug=…`.
- CJ stock read from `/product/stock/queryByVid` when the product call omits inventories (CJ items were 'unknown', so scored without delivery); migration 0014 re-reads CJ now.
- Keyword screen v2: 'ivory' (a colour), 'beer', 'rum', 'gin' no longer flag fashion and drinkware; A09 re-screens products flagged by v1 (owner-reviewed ones untouched).
- A15: offers priced before the margin floor existed get `min_price` and go back to A09; print-on-demand items use the personalised margin band without waiting for a category.
- Admin → Growth: supplier products table showing what each one is missing.
- A09 scores never-scored and newly priced products first (A15 sends repriced supplier products back as `pending`); daily validation cap 1000 → 5000 (migration 0013).
- Admin → Growth: "why products are not live" panel (score spread per status) and owner review of flagged/uncategorised products (OK to list / Remove).
- Startup: the seed only writes changed agent rows, uses short lock waits, and no longer keeps the site down on an existing database (503 at 11:15Z on 14 Dec).

## Unreleased — seasonal campaign (14 Dec 2026)
### Added
- `/christmas` gift guide (US market) with 8 collections by budget and interest, and `/new-year` with 4 collections (fitness, organising, planners, party). Products come only from the live catalogue (US offers, category/price filters, cheapest first); no free-text queries from server renders, so `search_history` stays a clean demand signal (S9).
- Honest delivery notes: partner-store items show the store's own date; items sold by us can take two weeks or more to the US; instant digital gifts for late shoppers. No invented cut-off dates.
- Date-gated site banner and home block (Christmas until 26 Dec, then New Year until 20 Jan); FAQPage, ItemList and BreadcrumbList JSON-LD; sitemap and llms.txt entries; tests.

## Unreleased — launch SEO and AI visibility (14 Dec 2026)
### Added
- Buying guides (S16.6): `/guides` with six evidence-based guides (AC size, TV size, laptops, appliance running cost, hosting renewals, real deals). Figures match our calculators (tested); no products, prices or reviews are invented. Linked from the header, footer, home, categories and tools.
- `/llms.txt` (AI visibility): plain map of guides, tools, categories and policies.
- Structured data (S16.2): WebSite, BreadcrumbList on categories/tools/guides/products, Article + FAQPage on guides, WebApplication on tools; Offer `url`; Product JSON-LD omits `offers` when there are none. JSON-LD is escaped for safe embedding.
- Canonicals and real meta descriptions on home, categories, tools and assistant; product pages get Open Graph with the product image.
- Search engine verification via env: `GOOGLE_SITE_VERIFICATION`, `BING_SITE_VERIFICATION` (S16.9).
- IndexNow key file and `scripts/indexnow.mjs` to submit sitemap URLs to Bing and other IndexNow engines.

## 0.5.2 — 14 Dec 2026
## 0.6.1 — 14 Dec 2026
### Added
- A09: affiliate-only products score low return risk to us (the merchant handles returns); direct sales stay 0 until return history exists.
- Ticks fail runs left "running" by a restart (over 15 min) and re-queue their tasks, so the agent's schedule is not blocked.
- Admin → Settings → Launch status: every switch the storefront and checkout need (flags, PayPal mode, readiness, countries, email, policy settings), live offer counts and feeds run. Names and on/off only, never values. Supplier tests now say plainly when DROPSHIPPING_ENABLED is not set.
### Fixed
- Supplier API feeds were skipped: A06 compared `DROPSHIPPING_ENABLED` to the exact string "true"; it now uses the shared flag parser (true/1/yes/on, any case).
- A feed's end-of-pass stale marking hit offers imported by another feed of the same merchant (186 offers on 14 Dec); now scoped to the feed's own import batches. Migration 0011 returns recently staled offers to pending.
- Lighter imports for the shared web process: 50-row transactions with a yield between them, Awin feeds 150 rows per run (was 500), 2 feeds per tick.

## 0.6.0 — 14 Dec 2026 (launch readiness for direct sales)
### Added
- Admin → Orders: paid orders with supplier item links, audited shipping-address reveal, record the supplier order, add tracking (emails the customer), mark delivered, start a refund. Migration 0010.
- Customer emails: order confirmation after a verified capture; shipped with tracking.
- Shipping/returns policy read `SHIPPING_TIME_TEXT` and `RETURN_WINDOW_DAYS`; delivery time and policy links shown at checkout.
- `SUPPLIER_SHIP_TO` accepts several countries (one supplier feed each).
- Awin programme commission rates (programmedetails) stored for scoring.
- End-to-end tests: supplier product → category → price → live (worker); checkout → paid → emails → supplier order → tracking → delivered → refund (API).
### Changed
- Publish threshold 40 for launch (owner decision 14 Dec; Admin → Settings → Targets now editable).
- A09 scoring uses data we hold: approved programme / verified supplier (merchant reliability), priced margin or commission (contribution), known delivery cost (delivery).
- A10 categorisation uses keyword lists and the feed's own category; retries products left in review.
- A06 runs every 15 minutes (was daily) with supplier feeds first; A10 → A15 → A09 run back to back after an import.
### Fixed
- Storefront "Search is temporarily unavailable" / empty pages: the site's own server-side page renders shared one 120/min rate limit; they now carry a per-process token and are exempt (visitors are still limited per IP).

### Fixed (urgent, 14 Dec ~13:50 IST outage)
- A09 activates supplier-fulfilled offers (dropship, print on demand) only when `DROPSHIPPING_ENABLED=true` AND every direct-sale readiness item in Admin → Settings is confirmed; while the gate is closed, live ones return to pending. The storefront never shows a product the checkout would refuse.
- Admin sign-in shows why it failed (wrong password, too many attempts, site restarting).
- The server now listens before startup work: while migrations, seed and Next.js load, `/api/health` reports the phase and any error (secrets scrubbed) and pages return a short 503 instead of an nginx 504. A failed startup retries every 30 s instead of exiting.
- Migrations wait at most 5 s for a table lock (retried 12 times, logging the open transactions that block them) and try the advisory lock instead of waiting forever, so a DDL statement can no longer queue every app query behind it.
### Added
- Supplier product sync for CJdropshipping (`CJ_API_KEY`), Printful (`PRINTFUL_API_TOKEN`) and Printify (`PRINTIFY_API_TOKEN`): the owner's chosen products become supplier feeds (migration 0009 `product_feeds.source`) with our cost, stock and delivery cost to `SUPPLIER_SHIP_TO`; A06 imports them in small slices only while `DROPSHIPPING_ENABLED=true`, then pauses 6 h after a full pass. Unknown delivery cost leaves the product unpriced (S7.6). Read-only: no orders. Admin → Settings → Test buttons. Stub-tested; live pending (S7, S8).
- Admitad integration (ADMITAD_CLIENT_ID/SECRET): connected programmes of the BUYSENSE ad space sync as programmes with gotolink?ulp= templates; A47 imports actions incrementally. Admin → Settings → Test and sync Admitad. Stub-tested; live pending.
### Fixed (urgent, 14 Dec ~12:05 IST)
- `AWIN_FEED_KEY` accepts the pasted feed-list URL; key-shaped values are redacted from errors.
- Admitad ad-space detection tolerates URL formats and lists the account's ad spaces when it cannot choose.
- DB: keep-alive, slow-query log (`[db] slow …` in Runtime logs, threshold `DB_SLOW_MS`), timeouts (983fb6b), admin DB diagnostics; Settings queries run in parallel.
- Site (including /admin) timed out after Awin feeds were registered: feeds were downloaded and parsed inside the web process with no unpacked-size cap. Now: 15 MB download / 25 MB unpacked caps, streaming read, async gunzip, max 3 feeds per tick, 500 rows per run for Awin feeds, oversize feeds retried daily, `FEEDS_PAUSED` switch, tick yields between agents (c645b5b).
- Awin integration (AWIN_API_TOKEN, AFF_AWIN, AWIN_FEED_KEY): joined advertisers sync as programmes with cread.php link templates (A19, every 6 h; no-longer-joined are suspended), their product feeds are registered with the key kept in env (`{env:AWIN_FEED_KEY}` placeholder resolved only at fetch), and A47 imports transactions per advertiser. Admin → Settings → Test and sync Awin. Stub-tested; live verification pending.
- Admitad/Mitgo site verification meta tag.
- Migration 0008: one "all markets" link template per programme (re-saving updates instead of duplicating).
### Fixed
- Agent readiness is recomputed when the server starts, so after a redeploy Admin → Agents shows new handlers and env flags (e.g. `AFFILIATE_ENABLED`) at once instead of waiting for the next tick.
- CI uses Postgres 18 to match Neon and the runner's `pg_dump`/`pg_restore` (CI had been failing on the backup restore tests since 13 Dec; code was fine).
### Ops
- GitHub's scheduled tick ran only twice in 18 hours; a manual tick on 14 Dec 05:17 UTC ran 31 agents, 0 failed. Hostinger cron is now the recommended trigger (OWNER_ACTIONS 1.9).

## 0.5.1 — 13 Dec 2026
### Added
- Cuelinks API v3 (reads `CUELINKS_API_KEY`, `CUELINKS_CHANNEL_ID`): Admin → Settings → Test Cuelinks runs real calls (ping, campaign search, link conversion, transactions) and marks the programme integrated only on success. A19 converts product links through the API and skips merchants that do not pay on the channel; A47 syncs transactions incrementally into the commission ledger (a paid commission never moves back). Tested against a stubbed API; live verification pending.
- Programme status `provisional` (migration 0007): for programmes whose terms allow promoting while they review the site (e.g. Amazon Associates). Treated like approved for links and commission imports; set only by an admin.
- Link templates can put the publisher id into an appended parameter (`{"tag":"{publisherId}"}`), for Amazon-style tag links. The id still comes only from an `AFF_*` env var.
### Fixed
- Admin → Settings no longer shows a blank page when the server is restarting after a deploy: it shows the error and a Try again button.
### Verified
- Cuelinks API v3 passed the live self-test (sign-in, campaigns, link conversion, transactions); programme integrated.
- Email self-test passed live (SMTP sign-in, test message, SPF, DKIM, DMARC).

## 0.5.0 — 13 Dec 2026
### Added
- Email through Hostinger SMTP (S18, S19): send log with daily limit (migration 0006), admin email self-test with SPF/DKIM/DMARC check, price alerts with confirm-by-email and one-click stop (List-Unsubscribe), support replies sent from Admin → Support. Earlier unconfirmed alerts are switched off until re-confirmed.
- Company details (S28): Shashwatek Innovations Private Limited, GSTIN, registered address, info@buysense.online and phone on Contact, About, Seller information, policies, footer, Organization structured data and the `business_details` setting.
- CMO A05 weekly priorities, International SEO A29 coverage report, Customer Feedback A46. 36 of 60 agents implemented.
- Contact form (Contact page) and Admin → Support inbox; Customer Support A41 triages enquiries and drafts replies only from published policy (migration 0005). Product Listing A12 (SEO meta from stored data), Content Verification A26, Trend Research A07 (on-site search). 33 of 60 agents implemented.
- Payment Reconciliation A48 (paid orders must match a verified capture), Internal Linking A27 (related products on product pages, migration 0004), Commission Optimisation A22, Business Intelligence A50, Conversion Optimisation A51. 29 of 60 agents implemented.
- Affiliate Link Management agent A19: builds tracked links from owner-entered templates (publisher ids only from `AFF_*` env vars), removes links on hosts outside the programme, suspends offers when a programme is not approved and restores them when it is.
- Commission Tracking agent A47 and commission report import (CSV from Awin/Impact/CJ-style exports): idempotent, a paid commission never moves back, stuck-pending and overdue-report owner actions, reversal-rate warnings.
- Admin → Programmes: add programmes, change status, link templates, commission report upload; feeds can be tied to a programme.
- Free tools (S13): product comparison page (/compare, T1), laptop selector (T5), desktop PC build checker (T7), software cost & recommendations (T9), compatibility checker (T17), laptop upgrade advice (T33), subscription renewal reminders as calendar files (T38). 38 of 40 tools work; T12 and T16 show what they await, with no link.
- "Compare with other products" on product pages.
### Security
- zod 4.6.7 and postcss >=8.5.35 (Hostinger scan: 3 high, 2 moderate fixed; pnpm audit clean).

## 0.4.0 — 13 Dec 2026
### Added
- Product feed importer (S8, AC3): CSV/XML/JSON parsing with network column defaults, owner-registered feeds (Admin → Feeds), Product Discovery agent A06 (sliced runs for the tick budget, stale marking after a full pass), provenance and price history.
- Rule-based restricted-product screen (S28) recorded on each product; flagged items go to review.
- Supplier feeds store cost breakdowns; A15 prices them from the category margin; A09 activates offers only when actionable.
- Admin: feeds tab, editable business targets (publish threshold), PayPal sandbox self-test.
- Migration 0003.

## 0.3.0 — 13 Dec 2026
### Added
- PayPal checkout (S15): order creation with server-side totals and idempotency, Orders v2 create/capture, webhook signature verification and replay protection, amount-mismatch escalation, fulfilment owner action on payment.
- Payment routing: PayPal for buyers outside India, BillDesk for India behind `BILLDESK_ENABLED` (adapter after approval).
- Storefront: Buy now → /checkout, PayPal return/cancel pages; admin: direct-sale readiness form and per-country direct-sales switches.
- Migration 0002 (orders.payment_provider, payment_mode, provider_capture_id).

## 0.2.0 — 13 Dec 2026
### Added
- Shared-hosting deployment for Hostinger web plans: `apps/server` single process (website + API + `/internal/tick`), agent tick mode (`apps/worker/src/tick.ts`), first-admin bootstrap, `BACKUP_MODE=external`.
- GitHub Actions: `Agent tick` (every 15 min) and `Backup` (daily, restore-verified, encrypted).
- HOSTING_HOSTINGER.md; owner decisions recorded in BUSINESS_RULES.md (both models, worldwide, all niches, PayPal with India limit).
### Changed
- A52 health skips Redis when the deployment has none. API `createApp` moved to `app.ts` so it can be embedded.

## 0.1.0 — 13 Dec 2026 (build session 1)
### Added
- Requirements traceability checklist for the full 34-section spec.
- `packages/core`: pricing & margin engine, opportunity scoring with 4 profiles, catalogue allocation, module flags & activation gates, 60-agent registry, dedupe, affiliate link builder, reference data (18 categories / 186 subcategories, 24 markets, 61 affiliate and 21 supplier research candidates).
- `packages/db`: foundation schema (60+ tables), checksummed migration runner with advisory lock, seed, business metrics.
- `apps/worker`: BullMQ orchestrator with DB-driven schedules, emergency pause, budget pause, retries, escalation; 21 agent handlers.
- `apps/api`: NestJS API with mandatory admin MFA, admin control centre, catalogue search, affiliate redirect, alerts, consent, analytics.
- `apps/web`: BuySense storefront, 31 of 40 free tools, assistant (deterministic), 14 policy drafts, sitemap/robots, admin dashboard.
- Docker Compose stack with Caddy auto-TLS for buysense.online; deployment, security, business-rules, integrations and owner-action docs.
