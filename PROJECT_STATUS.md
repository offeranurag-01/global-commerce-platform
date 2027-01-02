# Project status

## 1 Jan 2027 — buyers read that quotes come through BuySense (no migration)
- On claude/project-thread-nl6cgh, not live until merged. The request form, the assistant page, the confirmation email and the confirm page still said that suppliers quote the buyer; since 31 Dec private quotes go through BuySense (PR 220).
- Read in Admin, 1 Jan: 25 page visits of the assistant since launch, 0 confirmed outside requests, AI $0 today.
## 31 Dec 2026 — 20 new plant and gift items, plant prices +20% (S18.1a, no migration)
- Built and tested on claude/project-thread-kfuvno, not live until merged (launch freeze until 1 Jan, 11 PM IST). After the deploy: /our-products shows 39 plant items, the variegated agave at ₹600 and the plain dwarf jade bonsai at ₹960.
- Until then the live site shows prices below the shop's own for five items (₹390 against ₹500 four times, ₹1,320 against ₹1,350). They are WhatsApp orders only, so the price must be confirmed by hand.

## 31 Dec 2026 — private deals go through BuySense in every automatic email (no migration)
- Built and tested on claude/project-thread-c933d9, not live until merged. Open: a supplier's quote in the portal still reaches the buyer at the supplier's own price without the owner's approval step; 0 real quotes so far.

## 30 Dec 2026 — social post wording covers every trade (S17.4, no migration)
- Built and tested, not live until merged. After the deploy: the next /rfq/new or /business post names a product and a service besides the market-list entry.
## 29 Dec 2026 — WhatsApp messages in Admin (migration 0128)
- LIVE since 31 Dec (number linked; receiving, replying and writing first work). 2 Jan: the alert email fix is live (PR 224), and Meta shows the six texts with line breaks as approved; the site uses them after the next merge. The two lines below are history.
- Built on a branch, not live. Waits for: Meta's business verification, a WhatsApp app and number at Meta, and the owner's yes to the merge (OWNER_ACTIONS).
- 31 Dec: Meta's review is approved and Meta hosts the linking page. Writing first with approved texts is built. Left after the merge: link the number with the owner, enter the keys in Hostinger, enter the texts at Meta.
## 31 Dec 2026 — WhatsApp messages in Admin (migration 0128), LIVE
- Receiving and answering are proven live (31 Dec, 3:59 PM IST). Writing first is proven live since 1 Jan 2027: Meta approved the 6 texts, first messages delivered.
- On claude/project-thread-wkv8er, not live, each needs the owner's yes: 8db9666 alert email fix; then enquiries sorted by rules with missing details and follow-up (migration 0131).
- Next steps, not built: copy a sorted enquiry into the quote requests; ask the missing details automatically (needs the owner's yes); reading by an AI model (needs the owner's yes and stays inside the daily AI limit).

## 31 Dec 2026 — a clearer confirm step after a quote request (no migration)
- LIVE since 31 Dec, 2:19 PM IST (PR 218), with the phone link of 30 Dec. Reason: the first two requests from an outside address (30 and 31 Dec) were never confirmed. After the deploy: send nothing on the live site without the owner's OK; read confirmations in Admin.
- Page visits of the assistant since launch, read 31 Dec: 19. AI $0.

## 30 Dec 2026 — the assistant is offered before the quote form on phones (no migration)
- Built and tested on claude/project-thread-nl6cgh, not live until merged. Fits with the two waiting branches that change /rfq/new.
- Read in Admin, 30 Dec: the assistant had 18 page visits since launch, 0 real requests (the one request of 30 Dec is our own marked test), AI $0 today.

## 29 Dec 2026 — purchasing opportunity newsletter by email (migration 0125)
- Built and tested, not live until merged. After the deploy: /opportunities opens, one own address signs up and confirms, and /api/admin/opportunities shows confirmed 1. The sending needs EMAIL_MARKETING_ENABLED (A36) as today.

## 29 Dec 2026 — affiliate recruiting posts (D21, migration 0127)
- Built and tested, not live until merged; merge before 31 Dec, 1:30 PM IST. After the deploy: Admin -> Marketing lists 8 approved posts by affiliate-recruit, and /ads/affiliate-01-where-did-you-get-it.jpg opens. A33 publishes them; the first real post is not proven yet.
## 29 Dec 2026 — clean product texts in search results (S14, S16, no migration)
- Built and tested, not live until merged. After the deploy, once A12 has run: no /p/ page has a meta description with "&nbsp;" or "Overview:".
- Search Console, 13-27 Dec: 0 clicks, 70 impressions, 58 pages indexed, 1,515 found but not read by Google yet.

## 29 Dec 2026 — shorter quote request form, honest visitor counts (S12.7, S26, no migration)
- Built and tested, not live until merged. Why: 25-29 Dec, /rfq/new had 42 page opens, only 6 surely from outside, 1 form start and 0 requests sent.
- After the deploy: sign in to Admin once on each of our browsers, so its visits are left out. Then read /api/admin/evidence?path=/rfq/new (rfqFormByCountry). Older counts still include our own visits.

## 29 Dec 2026 — partner items stay on sale between slices (S8.3, S26.3, no migration)
- Built and tested, not live until merged. After the deploy: the UK shop count (200 on 29 Dec, 7 AM IST; it swung between 68 and 347) should stay steady for two days, and A06's run result shows "refreshed".

## 28 Dec 2026 — the purchasing assistant takes services too (no migration)
- LIVE since 29 Dec, 12:55 PM IST (PR 205), page checks right, no request sent on the live site. Checked: /assistant?q=daily+cleaning+services+for+our+office opens /business/assistant, the request form has the unit "service", and /assistant?q=car+service+near+me stays in the shop. The AI reading of a service is tested with rules and a stand-in only.

## 29 Dec 2026 — consultant terms version 2026-12-29 (D21g, no migration)
- Wording approved by the owner on a card, 29 Dec. Built, not live until merged. After the deploy: /partners/consultants shows version 2026-12-29 and no "72 hours".
- Admin showed 0 consultants on 29 Dec, 11:18 AM IST, so nobody needs the 30 days' notice; anyone who joins before the deploy does. No lawyer has checked the wording.
- The 12 months and "first registration" are applied by a person from the dated requests in Admin; no code enforces them.

## 28 Dec 2026 — one price list per store in each country (S8.3, no migration)
- Built and tested, not live until merged. After the deploy, once each of the store's feeds has finished a full pass: the US shop search for "3d scanner" shows no item in EUR or CAD.
- Open: the UK shop fell from 347 items (27 Dec) to 68 (28 Dec). An item not refreshed for 24 hours is hidden, and A06 reads 2 feeds a run. Cause not proven yet: needs the A06 log in Admin.

## 28 Dec 2026 — phone view and clearer shop items (S8, no migration)
- Built and tested, not live until merged. After the deploy: /rfq/new on a phone shows the first field clear of the analytics question; /p/lifetime-20-41ab9ab5 and the items titled in Japanese leave the US shop after each feed's next complete import.
- Left: some US items from partner feeds are priced in euros, yen or Canadian dollars, because one partner supplies a feed per region.

## 27 Dec 2026 — distinct plant names (S18.1a, no migration)
- Built and tested, not live until merged. After the deploy: /our-products shows no two plants with one name, and /our-products/dwarf-jade-bonsai-a148ae still opens.
- The product finder and import fixes of 25 and 26 Dec are proven live: 26 Dec 10:40 PM IST the import log had 7 clean runs, 170 items updated and 3 withdrawn; 27 Dec 9:37 AM the US feed had 10 new items.
- Countries with no shop checkout: India waits for CASHFREE_CHECKOUT=on, the UK needs VAT registration first (orders of 135 pounds or less), Australia only needs country prices and the owner's yes.

## 27 Dec 2026 — sign-up from every country, affiliate codes on Indian orders (migration 0119)
- Built and tested, not live until merged. After the deploy: /account/signup has no country chosen and lists Bangladesh, Nepal and Nigeria; Pakistan is missing there and on /affiliates.
- Not provable live yet: the affiliate credit on an Indian online order, because Cashfree is still in the owner's test.

## 27 Dec 2026 — purchasing assistant: right visitors, easier to find (no migration)
- LIVE since 27 Dec 1:23 PM IST (PR 195), checked live. Checks: /assistant?q=200+watt+speaker stays on the shop assistant, /assistant?q=need+supplier+for+packaging+boxes opens /business/assistant, and the homepage, /rfq/new and trade-size searches link to it. Admin's agents list then has cost_7d_usd (A41's cost of 26 Dec could not be read).

## 26 Dec 2026 — supplier sign-up and company pages (migration 0117)
- Built and tested, not live until merged. After the deploy: /supplier/register leads to /supplier, and "Request a quote" on a company page carries to=<page>.

## 26 Dec 2026 — One withdrawn supplier product no longer stops the import (S8.1, no migration)
- Read live in Admin, 26 Dec 3:56 PM IST: every A06 run since 07:15 UTC failed for the CJ feed with "Product has been removed from shelves" (one item of 263), so no CJ price or stock was refreshed and nothing new was published. Fixed and tested against a stand-in for the supplier; not proven live. After the deploy, A06's CJ row shows rows again and withdrawn 1.
- A62 (25 Dec fix) is live but was idle from 25 Dec 12:50 UTC: each keyword waits 3 days, and all had been searched. The next ones fall due from 26 Dec about 12:48 UTC.
## 25 Dec 2026 — free purchasing assistant for businesses (no migration)
- LIVE since 26 Dec 7:04 PM IST (PR 187); one real AI reading was right. Left: read the A41 cost row in Admin. Before the merge: The AI reading is tested with a stand-in only. After the deploy: open /business/assistant, read one real sentence with AI (nothing is sent), check the form and the A41 cost row in Admin.

## 25 Dec 2026 — Product Finder adds new items again (no migration)
- Read live in Admin, 25 Dec: A62 added 68 items on 17 Dec, 2, 17 and 18 on 20-22 Dec, then 0. Cause: always the first items of each search. Fixed and tested against a stand-in for the supplier; not proven live. After the deploy, A62's run summary shows trendAddedToday above 0, and /api/affiliates/products?country=US (260 before) grows.

## 29 Dec 2026 — service reels for 1 to 7 January (migration 0120)
- 14 reels queued, created_by 'service-reels', published by A33. Not live until merged; merge before the launch freeze (31 Dec, 6 PM IST). After the deploy: all 14 /reels/2027-01-0*.mp4 open.

## 25 Dec 2026 — 27 December creators reel, new terms (migration 0115)
- Tested, not live until merged; must be live before 27 Dec, 5 PM IST. After the deploy: /reels/2026-12-27-lastcall-v2.mp4 opens and the queue row points to it.

## 25 Dec 2026 — request form units, first answer matching, browser titles (no migration)
- Built and tested, not live until merged. After the deploy: /rfq/new shows the unit list and the bathroom shelves page has no "Banned From Amazon" in its title.

## 25 Dec 2026 — more own items in Singapore and Canada (no migration)
- The limit of 60 products per country is raised to 200. country-offers.int.test.ts 2/2 against a stand-in for the supplier. Not proven live: after the deploy, count /api/public/affiliates/products for SG (41 before) and CA (45 before); it fills up over about two days.

## 25 Dec 2026 — gap fixes (migration 0109)
- Duplicate buying guides, reseller notes in titles, keyword screen v3 on live titles, draft line on policy pages, one database retry, search tags. Not verified live until merged and deployed. After the deploy: /articles lists 4 A25 guides, old addresses redirect, A09's log names the products sent to review (the owner clears or removes them in Admin).
- Still open: a professional's review of the seven draft policies (OWNER_ACTIONS 2.3).

## 24 Dec 2026 — better terms for the first 100 affiliates (no migration)
- Off until the owner's figures are saved in Admin → Affiliates → "Better terms for the first 100 to join". affiliate.int.test.ts 17/17.

## 24 Dec 2026 — affiliate first steps (migration 0107)
- Panel and Admin track link copied, first post, first real visitor and first sale separately; ready-made reels, posters and captions are in the panel (apps/web/public/affiliate-kit). Checked with test data in a local browser; no real affiliate has joined yet. Next: creator storefronts (migration 0108).

## 24 Dec 2026 — "Our products" instead of studio names (no migration)
- Public pages, affiliate terms (2026-12-24d) and the affiliate email name no studio, maker or supplier. Admin keeps the internal names.

## 24 Dec 2026 — service reels on Facebook and Instagram (migration 0105)
Two reels queued for 24 Dec (created_by 'service-reels'), published by A33 through the existing video path. Caps for Facebook and Instagram are now 6 a day. Tested against a stand-in for Meta; the first live run is 24 Dec, 7 PM IST. Migration 0106 queues 14 more for 25 to 31 Dec, 5 PM and 9 PM IST.

## 24 Dec 2026 — affiliate sign-up, sign-in and panel; Admin payments (migration 0103)
- "Affiliate" on /account/signup and /account/login; the panel is /affiliates/me (session, or email and code). An affiliate and an account are matched by the verified email.
- Admin → Affiliates: all affiliates, "To pay now", "Payments you made". The owner pays outside the site and records it; nothing is paid automatically.
- Not yet proven with a real affiliate, sale or payout.

## 24 Dec 2026 — 25 bulk powders and 10 jars on /our-products and for affiliates (no migration)
India only, ordered on WhatsApp, delivery and GST extra. Awaiting the owner: full cost of a filled jar, and MRP, batch, packing and expiry dates on the labels before any jar ships (OWNER_ACTIONS).

## 24 Dec 2026 — empty CJ answers no longer hide products (no migration)
CJ answered one list request with nothing and A06 marked all 261 CJ products stale. An empty list is now a failed read, retried after 30 minutes; offers are left alone (suppliers.int.test.ts). After the deploy the CJ list is read again on the next A06 runs, 25 items per 15 minutes.

## 24 Dec 2026 — commission details private (no migration)
- Public pages and APIs say only that a commission is paid on sales; rates and per-item estimates come from POST /affiliates/me after joining. AFFILIATE_RATES and the commission functions must not be imported in apps/web.

## 24 Dec 2026 — 75 permanent marketing campaigns (migration 0099)
- Register, daily A01 audit, A60 report section, campaign tags on supplier and consultant sign-ups. Not verified live until merged and deployed. The site does not start new campaigns by itself: agents keep their existing duties, and the project's campaign thread schedules the rest. Not built: file or photo upload on the quote form (campaigns 19, 49, 50), group orders, auctions, voice input. No Admin page yet (API only). Next free migration: 0100 (0098 is the campaign posts).

## 24 Dec 2026 — affiliate programme (migration 0095)
Admin → Affiliates (own tab): each affiliate's details, clicks without known bots, sales, commission waiting / due / paid. Affiliates see their clicks per day and payouts at /affiliates/me.
- /affiliates sign-up with instant links, private results page, admin recording and payout approval. Not yet proven with a real sale.

## 23 Dec 2026 — sales agents per country (migration 0087)
- D22h: new-supplier welcome email no longer calls public-source companies "buyer matches"; stricter matching. Next migration 0089.
- D22i: buyer email audit fixes: testing offer only to makers, "... Arms" companies excluded, local-service tenders skipped, follow-ups held for wrongly targeted leads.
- D22m: automatic buyer/supplier emails signed by the named sender with the public phone (no title).
- D22l: stricter free address checks, "not monitored" auto-replies, food/FMCG pitch and own-trade pitch for general buyer emails, provable company facts (CIN, DPIIT), demand_focus weighting in GCC/KE/BD/IN.
- D22k: asked-now leads first for buyer first emails (up to half the cap per country); general first emails halve above 3% bounces and pause above 5%; quick opt-outs shown apart; held countries crawled last.
- D22j: holiday sending calendar: US emails wait until 2 Jan then restart slowly; other countries skip only their public holidays.
- D22g: supplier emails lead with real open demand in the supplier's trade (RFQ, open tender, asked-now lead; contracts won worded as our sourcing); matched suppliers first; /supplier shows the honest open-request count. Next migration 0088.
- D22f: Admin → Procurement → Add sales agents (+ Never email again); partner emails name the country's current needs; free finder files forwarders, agents and trading houses as partners. Before this: 0 partner leads, 0 consultant sign-ups live. Next migration 0088.

## 23 Dec 2026 — 0.12.42 posted buyer requirements (migration 0085)
- Open tenders from UK Contracts Finder (daily) and 26 open-licence Open Contracting registry publications (weekly each) become "asked now" leads with the buyer's published procurement email; tender email offers to bring suppliers to the tender, free. Registry counts to be checked live after deploy (sandbox cannot reach the download host).

## 23 Dec 2026 — 0.12.41 winners and country spread (migration 0084)
- Free own-site check (name + postcode) so contract winners become proven leads; earlier no-website winners retried. Max 25% of a day's first buyer emails per country.

## 23 Dec 2026 — 0.12.40 honest timing (no migration)
- No outreach email or consultant page promises quotes within 72 hours; all say first results within 24-48 hours, quotes as suppliers reply. Saved campaign texts softened at send.

## 23 Dec 2026 — 0.12.39 proof of need, 50/50 split (migration 0083)
- Buyer leads carry need_level asked/awarded/general with product, quantity, source link and date; first emails 50/50 proven vs general (unused proven slots to general); report item 14 and Admin by level. 'Asked' has no feed yet (next: open-procurement requirement sources).

## 23 Dec 2026 — 0.12.38 business pages (migration 0082)
- /companies directory and /companies/<slug> pages for verified businesses that opt in; new suppliers emailed matching buyer requests and likely buyers within the hour (or "nothing yet"); owner alerted to verify; one line in outreach emails.

## 22 Dec 2026 — 0.12.37 free sources first (no migration)
- PAID_AI_SEARCH = fallback (default) / off / on. Routine paid searches off; paid only when free sources found nothing (buyer reply, RFQ, countries without a free source), inside the daily AI cap (owner: USD 2 a day in all until the first order; hard stop is the build thread's change). Free contact and contract-winner lookups (crawler, Wikidata). A63 unchanged.

## 22 Dec 2026 — 0.12.36 country agents (migration 0081)
- One agent per country: Wikidata refill every 15 min across all countries (oldest turn first), A20 paid search 5 countries per search (no-free-source countries first), Admin table by country. Live speed not measured yet (Chrome off).

## 22 Dec 2026 — 0.12.35 one search scope
- Buyer outreach countries always from OUTREACH_EMAIL_COUNTRIES; A20 rotates every emailable country; excludedTrade() enforced at crawl, import and send; report item 13 country/trade spread with >50% warning.

## 22 Dec 2026 — 0.12.33 worldwide company search
- Wikidata refill skips the US, one 50-row page per country, backs off on 429/503/403/timeouts; safe URI decode in the crawler. Estimate only: 150-350 non-US emailable addresses a day once refills succeed from Hostinger.

## 22 Dec 2026 — 0.12.32 outreach volume fixes
- Mail limit 300 → 1,000/24 h (Hostinger mailbox); limit-skipped prospects keep their turn (0077); send first, every 15-min run; MX check before first emails; award lookups keep USD 0.25 of A37's AI share. Buyer ramp still held at 201 (bounce 4.2%) until the owner resumes it.

## 22 Dec 2026 — 0.12.31 supplier search on buyer replies
- Genuine buyer reply naming a product → one supplier search (max 10/day), owner emailed; reserved inside the AI cap (routine AI stops first). A20 sweeps responding sectors first. Migration 0076.

## 22 Dec 2026 — 0.12.30 every traded product (HS 1-97 + services)
- 70 trade sectors (14 added, fresh fruit and vegetables own sector); buyer rotation reaches all (14 were skipped); A20 Indian exporters reach every sector. Excluded: arms, explosives, CITES, furskins, tobacco, narcotics, radioactive, financial.

## 22 Dec 2026 — 0.12.29 testing stream (Matestlab)
- apps/worker/src/handlers/testing-stream.ts; TESTING_DAILY 100. Next candidate source: CPSC recalls (terms not yet checked).

## 22 Dec 2026 — 0.12.28 contract-award winners as buyers
- contract_awards table (0075), apps/worker/src/handlers/contract-awards.ts, called from buyer-outreach each run (collect once a day per source).

## 22 Dec 2026 — 0.12.27 outreach worldwide except Pakistan
- Owner 22 Dec: whole world except Pakistan. Policy in packages/core/src/outreach-countries.ts (195 emailable countries). Party-level sanctions screening before any deal is not built (owner action).

## 22 Dec 2026 — 0.12.26 A18 bounce suppression
- PR 79 merged (ca01037). A18 (after PR 80's loader fix) now passes mailer-daemon reports to recordBounceReport; permanent failures suppress the address.

## 22 Dec 2026 — 0.12.25 more crawling, NAICS words, bounces, overpaying check
A37 crawl-only runs at :05/:35/:50 (own server). NAICS codes shown as industry words. "Are you overpaying?" checker on /rfq/analyse#check. recordBounceReport ready for A18. Reply tracking depends on A18 imapflow fix (build thread).

## 21 Dec 2026 — 0.12.24 personalised emails
Buyer emails name the items the company buys (or its industry); supplier subjects name their products. A/B: ab-items vs ab-invoice (send one invoice, we beat it or confirm fair price) per company, results in report item 10. RFQ-matched sellers get "Buyer enquiry: quote needed for <item>".

## 21 Dec 2026 — 0.12.23 consultants daily
Partners/consultants searched every 4th hour every day; up to 150 partner first emails/day ahead of buyers within the 600 buyer stream.

## 21 Dec 2026 — 0.12.22 max outreach
600/day buyers + 200/day suppliers (owner 21 Dec), every day 06-22 UTC, 200 reserved; holds unchanged. Discovery never capped: floor 1,000 fresh published addresses/day shown in report item 12; crawl 300 sites/hr. Buyers record what they sell; a confirmed RFQ matching it adds them as supplier prospects (A37-rfq-match), no blanket pitch. Real limit = published addresses found.

## 21 Dec 2026 — 0.12.21 every trade and item
Owner standing rule: no fixed products. A37/A20 rotate over 56 trade sectors (all HS goods sections + software, AI, services) plus demand topics and exploration; generic "anything you buy / list anything you sell" emails; report item 12 search breadth. Next proposed: open-demand scan (public tenders/buy leads) matched to suppliers.

## 21 Dec 2026 — 0.12.20 registering as
Sign-up dropdown (customer / business / supplier / consultant) stored on the account; each goes to its next step. Owner then said: no new features until demand appears.

## 21 Dec 2026 — 0.12.19 consultant programme
Consultants sign up free at /partners/consultants, get a code and RFQ link; their RFQs and plain requirements (no RFQ needed) are linked; share agreed per deal in writing, no fixed % (owner card). Owner verifies in Admin → Procurement → Consultants. A37 partner emails invite consultants, brokers and forwarders. No payouts automated.

## 21 Dec 2026 — 0.12.18 contact discovery first
Crawler follows own-site contact/procurement links (6 pages max); daily report item 11 shows email-found share and buyers contacted, flags STARVED.

## 21 Dec 2026 — 0.12.17 no fixed products or services
Owner: explore any product/service. Demand topics (failed searches, RFQs, requests, CJ not_found gaps) drive A37 buyer search (rotation campaign/demand/explore) and A20 supplier search (every other day); Wikidata and SAM accept any industry.

## 21 Dec 2026 — 0.12.16 crawler → emails
30,000 crawler companies were all suppliers, 43 crawled, A37 budget-paused after one run a day. Now: A37 never paused (AI share checked per call), crawl every run, 8 sites at once, SAM role=buyer import, Wikidata 55 s timeout. Next: run "SAM supplier import" with role=buyer.

## 21 Dec 2026 — 0.12.15 supplier terms per project
Owner blocked verifying MATEST by the 1% field. Terms 2026-12-21 name no %; fees agreed per RFQ / per deal. Verify needs no fee. MATEST/Paper Arizona accept the new terms in their portal.

## 21 Dec 2026 — 0.12.14 A37 24/7
Discovery runs hourly every day; emails only weekdays 06-22 UTC; A37 AI share USD 0.60/day.

## 21 Dec 2026 — 0.12.13 buyer discovery feeds campaigns
Campaigns got 0 sends: discovery now searches for each campaign that is short of prospects and matches crawler prospects by product word. Open question for owner: shared AI budget USD 1.50/day may cap discovery.

## 19 Dec 2026 — 0.12.12 shorter outreach copy
Owner: clean message, no download, what we do for them / what we want. Outreach rewritten as "What we do for you" / "What we need from you". Inline HTML, no attachments.

## 19 Dec 2026 — 0.12.11 formatted emails
Owner: emails must be well formatted so buyers and suppliers read them. All site emails now HTML with plain-text fallback; outreach templates have bold highlights and a button. Previews: /mnt/project-files/marketing/email-preview/.

## 19 Dec 2026 — 0.12.10 emails from info@
Owner: all emails from info@buysense.online, not Gmail. New workflow "Send email from info@" queues owner-requested emails; A36 sends them hourly. Next: Paper Arizona invite after merge.

## 19 Dec 2026 — 0.12.9 supplier verification + emails from info@
Owner couldn't find where to confirm suppliers: Verify is now at the top of Admin → Procurement and emails the supplier. Registration sends a thank-you email. Owner wants all emails from info@buysense.online, not Gmail. Paper Arizona (paperarizona.com, Delhi) to be invited via Add supplier after merge.

## 19 Dec 2026 — 0.12.8 Buyer campaign workflow
Daily tactics can set buyer email campaigns from GitHub Actions when the admin browser (Chrome) is unavailable. Next: run it for q1-office-it-refresh (21 Dec – 4 Jan) once merged.

## 18 Dec 2026 — 0.12.7 Matestlab partner page
Owner asked to announce Matestlab (MATEST Labs) as BuySense's testing services partner on all social pages and the website; owner confirmed Matestlab agreed to the partner naming and logo use. Built /partners/matestlab (all services from their deck and write-up, testing quote form via RFQ), homepage band, /rfq/new card, footer links. Social posts (FB, IG, Pinterest, LinkedIn) go out after merge and deploy. Next: owner merges.
## 18 Dec 2026 — 0.12.6 fee per RFQ + supplier form fixes
Owner chose "fee set per RFQ" for every supplier (new terms version 2026-12-18; existing suppliers keep 1% until they re-accept). A real supplier (MATEST) was blocked by the 2-letter country field: Country and Ship-to are now searchable dropdowns with regions; catalogues can be CSV, Excel or PDF (PDF/.xls added by hand by the team); thank-you message after registration. Next: owner merges; owner sets the fee on each open RFQ in Admin → Procurement.
## 18 Dec 2026 — 0.12.5 Admin → Directory
Owner asked where to see supplier details and wanted one admin view with all suppliers, customers, businesses and leads across the five divisions. Built a read-only Directory tab (counts per division, searchable lists, record details with outreach/quotes/orders, CSV export, audited). Merge needs the owner's OK.

## 18 Dec 2026 — 0.12.4 SAM fix + MATEST Labs
The first SAM.gov run downloaded the extract (the owner's key works), but it read 0 rows because of a nested zip. That is fixed now. The owner asked to add MATEST Labs (product testing, Delaware) as a supplier: there is now an "Add supplier" workflow and a services invite for testing labs. After merge, run "Add supplier" for MATEST and rerun "SAM supplier import".

## 18 Dec 2026 — 0.12.3 more free supplier sources
Owner asked for other ways to get suppliers and supplier details for RFQs. Built: SAM.gov monthly import (US manufacturers/wholesalers with their own websites; the crawler reads published contacts) and supplier price-list links read daily. Waiting on the owner: free SAM.gov public API key as GitHub secret SAM_API_KEY (OWNER_ACTIONS 9.1). Checked and not built: GeM (no public bulk data), trade-fair exhibitor lists (terms restrict reuse), Companies House/GLEIF (no websites). Export promotion council directories list emails without websites: owner decision needed on the "own-site emails only" rule.

## 18 Dec 2026 — 0.12.1 extension everywhere
Owner: extension must compare on any website, and when there is nothing to compare, say when the comparison will be ready while agents research it. Done (research request feeds A62). Chrome Web Store listing in progress from the owner's haathbazaar6 developer account.

## 18 Dec 2026 — 0.12.0 growth features (owner's 7-point list)
Owner asked to work on 7 items. Already live: comparison (1), reverse marketplace/RFQ (3), business buying (4), MCP registry (7). Built now: total delivered cost (1), Price Watch (2), browser extension source (5), widgets (6), SDK/n8n/OpenAPI/MCP watch tool (7). Owner-only next steps: Chrome Web Store USD 5 account, Edge/Firefox accounts, ChatGPT merchant application, npm (OWNER_ACTIONS §8). Measure weekly: confirmed watches by source, widget/extension visits (utm_source).

## 18 Dec 2026 — 0.9.18 buyer email campaigns
Daily tactics can now run as tagged buyer-email campaigns, judged per campaign on sends, replies, opt-outs and RFQs. First two (India 2027 sourcing, January packaging) run 18–24 Dec once deployed.

## 17 Dec 2026 — 0.9.17 supplier terms version 2027-01-01
Owner-approved fees for new agreements from 1 Jan 2027 (RFQ 1.5%, Business 2%, India desk 3%, savings 15%, floor 1.5%). Existing suppliers keep 2026-12-17 rates. Nothing is charged by this change: commission is still recorded as expected only, earned after paid + delivered + 30 days.

## 17 Dec 2026 — 0.9.16 free company finder + mailbox split
Wikidata + own-site crawler feeds buyer and supplier outreach worldwide (no EU) at no AI cost; 250/250/250 mailbox split with warm-up and auto-hold; suppliers offered input sourcing. Not yet live-proven: first real crawl runs after deploy (check Admin → Procurement counts). Companies House / SEC EDGAR / OpenCorporates sources need keys or terms review (not built).

## 17 Dec 2026 — 0.9.15 RFQ first answer + email ramp
Every confirmed RFQ gets first (unverified, clearly labelled) supplier options within ~20 minutes. Buyer emails ramp 75 → +5/day → 400 with automatic hold on bounces/complaints/throttling. Next: supplier terms version effective 1 Jan 2027 (RFQ 1.5%, Business 2%, India desk 3%, savings 15%; owner approved in the GMV strategy thread).

## 17 Dec 2026 — 0.9.14 $1B GMV strategy (divisions part)
Outreach aimed at $50M–2B companies in 7 categories, US first; free sourcing pilot + India sourcing desk email; channel-partner emails; suppliers in the same categories; GMV counts only PO/invoice/supplier-confirmed orders. Weekly numbers go to the GMV strategy thread on Mondays.

## 17 Dec 2026 — 0.9.13 high-ticket B2B focus + GMV tracking
Owner goal: USD 1B GMV in a year at ~1% take. Buyer outreach retargeted to large companies and procurement firms (same caps/countries). Daily report shows GMV (never revenue) and progress to the goal. Development freeze otherwise in force.

## 17 Dec 2026 — 0.9.12 division revenue view
View division_revenue_monthly: earned vs expected RFQ commission (earned only after paid + delivered + 30 days, net of refunds). Owner records order progress in Admin → Procurement. Build thread (item 15) can join it with shop revenue. Next: PayPal subscriptions per plan after founder OK.

## 17 Dec 2026 — 0.11.0 purchasing intelligence, step 1 (when to buy)
Owner direction: BuySense becomes a purchasing intelligence layer above marketplaces (what, where, when to buy, how to save). Step 1: deterministic "Buy now or wait?" verdict on product pages, API v1 and MCP get_product. Strategy and channel plan in the project thread. Next (no owner input): MCP directory listings prep, "where to buy" cross-store comparison pages, browser extension source (publishing needs the owner's Chrome Web Store account).

## 17 Dec 2026 — 0.9.11 supplier terms + buyer outreach
Owner items 8 and 6. /supplier/terms published (founder-approved defaults), portal acceptance required to quote or sell in the shop, per-supplier agreed rates in Admin, expected commission stored on accepted quotes. A37 buyer outreach 25/day to businesses in 8 non-EU countries (migration 0050). Next: division revenue view (subscriptions, commissions net of refunds) for the build thread's finance tracking; PayPal subscriptions per plan after founder OK.

## 17 Dec 2026 — 0.9.10 RFQ alerts for verified suppliers
Owner item 4: A40 sends verified suppliers one daily digest of matching new RFQs (no buyer details); opt-out in the portal. Migration 0048.

## 17 Dec 2026 — 0.9.9 pricing plan step 1
Owner monetization plan: plans and fee rules in packages/core/src/monetization.ts, public /pricing (paid plans 'planned, not charged yet'), A61 30-day pricing review. Next: PayPal subscriptions, live only per plan after founder approval (system_settings.pricing_live).

## 17 Dec 2026 — 0.9.8 US supplier items in the shop
Owner item 10: verified portal suppliers' US-stocked items sell in the shop once the owner records their written dropship agreement (Admin → Procurement). Migration 0047. Owner places orders (A42 names supplier + SKU + email).

## 17 Dec 2026 — 0.9.7 suppliers worldwide
Owner: buyers and suppliers worldwide. A20 discovery rotates 12 regions, A37 outreach takes countries in turn 06:20–22:20 UTC weekdays, worldwide email wording for non-US suppliers. Migration 0046.

## 17 Dec 2026 — 0.9.6 quotation PDF upload + export
Owner item 12 done: upload PDFs on /rfq/analyse (text layer only, not stored), download the comparison as CSV or print/save as PDF.

## 17 Dec 2026 — 0.9.5 independent API/MCP test
Owner item 9. The MCP server is now tested with the official MCP SDK client over HTTP, and `apps/api/scripts/api-smoke.mjs` checks the live API/MCP (full run needs an owner-created key from /developers/keys). Next in this thread: PDF quote upload + comparison export (item 12), US domestic fulfilment suppliers (item 10), RFQ alerts to verified suppliers (item 4), commission terms and B2B buyer plan for owner decision (items 8, 6).

## 17 Dec 2026 — 0.9.4 supplier outreach
A37 emails prospective suppliers (published business addresses on their own domain only) from info@buysense.online, weekdays in US hours, cap 25→50→75/day, opt-out + postal address, 2 follow-ups, stops on any reply. Pause/Resume in Admin → Procurement. Migration 0045. First live sends depend on prospects having a published email (A20 now records them; A37 looks up 8 per run).

## 17 Dec 2026 — 0.10.0 frontend redesign
New look site-wide from the owner's concept (design system, homepage, nav, assistant, product pages, checkout, business/RFQ). Audit script: `node scripts/audit-site.mjs <base> [--submit-checkout] [--skip-images]`. Rollback point = main before the redesign merge (revert the squash commit). Next: real-photo staging preview check by the owner, then merge; re-run the audit against the live site after deploy (without --submit-checkout, since PayPal is live).
## 17 Dec 2026 — 0.9.3 BuySense API + MCP (free beta)
Self-serve keys at /developers/keys, REST API v1 and MCP server at /api/mcp (search, offers, quote comparison, RFQ with email confirmation), limits 1,000/day and 60/min per key, usage metered. Migration 0044. Docs /developers/docs. Next: supplier outreach by A37 (owner: 50-75/day from info@buysense.online, ramp 25→50→75), API pricing (owner).

## 17 Dec 2026 — 0.9.2 supplier portal
/supplier (register → owner verifies → CSV catalogue, open RFQs, quotes) and /account/rfqs (buyer compares supplier quotes by total cost; "Proceed" creates an owner action, nothing is charged). Migration 0041. Admin → Procurement → Registered suppliers. Next: RFQ alerts to verified suppliers, supplier catalogue import, A37 outreach once the owner OKs the email template, then Phase C (API keys/MCP).

## 17 Dec 2026 — 0.9.1 procurement Phase A
Owner's "Autonomous CEO" mandate. Migration 0040: partner_prospects/outreach_log (A20 daily US-first supplier research, A16 affiliate candidates; never called partners until the owner approves with evidence), business_quotes (A40 drafts priced quotes on business RFQs from our own offers with known cost and positive margin; owner approves in Admin → Procurement before the buyer is emailed), experiments (A61 measures weekly experiments; owner keeps/kills). A60 daily email has a PROCUREMENT section. Next: Phase B (supplier outreach template for owner OK, supplier accounts/portal, A63 RFQ Desk), Phase C (API keys/MCP), Phase D (landed cost, recurring, group buying, ratings, AI Pro).

## 17 Dec 2026 — 0.9.0 BuySense divisions, Phase 1
Division bar + /business, /ai, /rfq, /developers with honest status badges; early access lists (migration 0039); RFQ form; AI quotation analyser; budget planner; cheaper alternatives on product pages. Plan doc: https://claude.ai/artifact/X6BFLEhzBoskaXgAG7QFKZ. Next (Phase 2): business accounts, reorder-for-approval, multi-store list optimiser, landed-cost estimates, supplier scores, AI Pro via PayPal Subscriptions once the owner sets price and terms. Phase 3 needs partners/legal: supplier portal + negotiation, group buying, savings-fee contracts, public API.

## 17 Dec 2026 — 0.7.7 buyer accounts
Sign-up with profile, password + emailed 6-digit code login, forgot password, buyer dashboard at /account (orders, profile, addresses, price alerts, rewards, security). Migration 0031. Uses the live SMTP mailbox; no new env vars (optional: BUYER_SESSION_DAYS, ACCOUNT_CODES_PER_EMAIL_PER_HOUR, ACCOUNT_CODES_PER_HOUR). Next: prefill checkout from the saved address, wishlists.

_Last updated: 13 Dec 2026 (end of build session 1). Update this file at the end of every session; the next session starts here._

## 17 Dec 2026 — 0.8.0 AI shopping agents
AI shopping agent with store price comparison (/assistant), "Find it for me" requests worked hourly by A40 (never buys), /sell page (AI listing writer + seller applications), and new agent A62 Product Finder (unmatched searches → CJ US warehouse → My Products → A06 → shopper emailed). 59 of 62 agents have handlers. A62 needs CJ_API_KEY (already in Hostinger) and DROPSHIPPING_ENABLED=true for A06 to import. Login/buyer dashboard is a separate thread.

## 15 Dec 2026 — 0.7.5 security hardening
Site shield, login/2FA lockouts, form/email ceilings, consent opt-out only, hourly A55 threat watch with click-burst exclusion, Dependabot + weekly audit (SECURITY.md). After deploy, check Admin `/api/admin/security/summary` → `visitorsToldApart` must be true (shield limits are per visitor address). Owner options: make the repo private; Cloudflare free plan in front of Hostinger.

## ▶ 14 Dec 2026 ~5 PM IST — Growth + marketing (0.7.0)
**15 Dec (later):** 0.7.2: A17 (Admitad auto-join, max 5/day) and A38 (referral 5%/5% with margin floor) built on owner decisions → 58 of 61 agents have handlers; A31/A32/A35 off by owner decision. Startup migration-lock fix 1ef6899.

**15 Dec:** 0.7.1: A08, A13, A16, A18, A24, A28, A20, A25, A37, A40 built → 56 of 61 agents have handlers. A24/A28 need the Search Console key in env. Off by owner decision: A31 (vidIQ video made by Claude daily instead), A32 YouTube, A35 LinkedIn. Waiting on owner decision: A17 automatic applications (suggest no), A38 referral reward.

61 agents (A61 Growth added on the owner's request). Working without new keys: A61, A30 (drafts). After keys/flags (OWNER_ACTIONS 6a): A33, A34, A36, A39. Paid ads budget Rs 100/day (owner, 14 Dec). Every post/email/ad needs owner approval in Admin → Marketing.

## 14 Dec update
Live-verified today: Awin (12 advertisers, 32 feeds) and Admitad (ad space 3035485, 3 programmes). Hostinger cron ticks working. Site hang at ~12:00 IST fixed by feed caps + DB timeouts (c645b5b, 983fb6b); diagnostics at /api/admin/diagnostics/db.
Awin integration built (stub-tested); waiting for owner's `AWIN_API_TOKEN` + `AWIN_FEED_KEY` and Admin → Settings → Test and sync Awin (OWNER_ACTIONS 3.2f). Mitgo verification tag added. Tick 401 was the owner's cron placeholder/hour field; owner fixing.
Agents had gone stale because GitHub's scheduled tick barely ran (2 runs in 18 h). Manual tick at 05:17 UTC ran 31 agents, 0 failed. The server now refreshes agent states on start. Owner to add Hostinger cron (OWNER_ACTIONS 1.9). CJ Affiliate approved (property 101958677, no advertisers joined yet). Amazon IN set to provisional with tag template. `AFFILIATE_ENABLED=true` set.

## ▶ Launch readiness — 14 Dec 2026 evening (owner wants sales from 15 Dec)
Owner steps in order: **LAUNCH_CHECKLIST.md**. Built today: Admin → Orders (manual fulfilment), order emails, catalogue flow fixes (A06 every 15 min, A10 keywords, honest A09 inputs, publish threshold 40 by owner decision), search fix (SSR rate limit), A42/A43/A44/A21 → 40 of 60 agents. Next build: LLM provider abstraction (A25, A40, A16, A20, A37) gated on LLM_API_KEY.

## ▶ Update 14 Dec 2026 (afternoon)
Live-verified 14 Dec: Awin (12 brands, 32 feeds), Admitad (ad space 3035485, 3 programmes), Hostinger cron ticks. New: supplier product sync for CJdropshipping / Printful / Printify (read-only; migration 0009; A06 imports only with `DROPSHIPPING_ENABLED=true`); waiting on owner's keys (OWNER_ACTIONS 7.1–7.5) and the Admin → Settings supplier tests. Next build: LLM provider abstraction (A16/A20/A25), CJ Affiliate API, Admitad feeds.

## 15 Dec 2026 — 0.7.3
Owner target $5,000 revenue in December (commission + margin, not GMV), tracked hourly by A61 in Admin → Growth. Agents also tick in-process every 5 min. FB posts use a Page token. A39 reports clicks/CPC daily. Social caps FB 3 / IG 3 / Pinterest 10.

## ▶ RESUME POINT — end of 13 Dec 2026 (owner offline; restart here)
Code is all on `main` (latest: Admin id-parameter field, 99953d1 + this checkpoint). Live at buysense.online on Hostinger + Neon. 36 of 60 agents real; 38 of 40 tools.

**Verified live today:** PayPal sandbox self-test · Email (Hostinger SMTP, SPF/DKIM/DMARC all ✓) · Cuelinks API v3 self-test (programme `integrated`; Amazon India not affiliated on Cuelinks).

**Owner's first steps tomorrow (details in OWNER_ACTIONS.md):**
1. 3.2e Amazon Associates India (owner chose to show links while Amazon reviews): Hostinger env `AFF_AMAZON_IN=buysense05-21` → redeploy → Admin → Programmes → Amazon Associates India status **provisional** → Links & reports template `{url}`, hosts `amazon.in`, env `AFF_AMAZON_IN`, id parameter `tag`.
2. Set `AFFILIATE_ENABLED=true` in Hostinger when ready for links to appear.
3. Add product feeds (Admin → Feeds) tied to Amazon / Cuelinks programmes; nothing shows on the site without products.
4. Applications still open (tracker `/mnt/project-files/global-commerce/APPLICATIONS.md`): Awin registration errored, impact.com, CJ, suppliers pending; each needs the owner to type passwords / solve CAPTCHAs.

**Next build work (Claude):** Amazon product source (Amazon India allows linking product pages; Product Advertising API needs 3 sales first), LLM provider abstraction gated on `LLM_API_KEY` (A16/A20/A25), then remaining agents per AGENT_REGISTRY.md. Remind owner to make the repo private when the build is complete.

## Summary
**Hosting decision (13 Dec):** start on Hostinger web hosting + Neon free Postgres, agents in tick mode, no VPS yet (HOSTING_HOSTINGER.md). Owner decisions on models/markets/niches/PayPal are in BUSINESS_RULES.md.

Phase 1 (foundation) is built and tested. Parts of phases 2, 3, 5 and 6 are in place. **Live at buysense.online since 13 Dec 2026** (Hostinger Web App + Neon; agents via 15-min tick; daily encrypted backups verified). **No real products, partners or revenue exist yet**; the catalogue is empty by design until affiliate programmes approve the site.

## Done and verified (tests in TEST_RESULTS.md)
- Requirements traceability: `docs/REQUIREMENTS_CHECKLIST.md` (all 34 sections, 60 agents, 40 tools, 45 dashboard sections, 30 acceptance criteria)
- Monorepo: `packages/core` (domain logic), `packages/db` (schema, migrations, metrics), `apps/worker` (agents), `apps/api` (NestJS), `apps/web` (Next.js)
- Database: 60+ tables covering every S26 entity, provenance on offers, idempotency keys, pgvector, FTS, synthetic-data flag
- Pricing engine (S10 formula reproduces 30.77), scoring (S9), dedupe (GTIN/MPN/fuzzy), affiliate link builder with attribution protection
- Orchestrator: 60 agents registered, 36 with real handlers (incl. A05 CMO priorities, A29 market coverage, A46 feedback, incl. A12 listings, A26 content checks, A41 support triage, incl. A06 discovery, A19 affiliate links, A47 commission tracking, A48 payment reconciliation, A27 internal linking, A22/A50/A51 analysis), DB-stored schedules, no duplicate schedulers on restart, emergency pause, budget pause, retries, escalation to owner actions
- Admin API + dashboard: MFA login, real-time overview from DB, agent table with run/pause/resume/logs/schedule/budget/permissions, failed tasks + retry, owner action centre with automatic continuation, daily reports, settings
- Storefront (BuySense brand): home, categories, search, product page with offers/price history/alerts/structured data, AI assistant (deterministic mode), 23 calculators + 15 catalogue tools incl. product comparison (38 of 40; T12 review summariser and T16 coupons await external sources), 14 policy drafts, sitemap (eligible pages only), robots
- Docker Compose (Postgres+pgvector, Redis AOF, migrate, api, worker, web, Caddy auto-TLS for buysense.online)

## AI phone line (29 Dec 2026)
The assistant and the number run at Bolna, outside this repo (incoming calls only). `apps/api/src/phone-call.controller.ts` emails each finished call to the owner. Next: enter the webhook address in Bolna after the deploy and check it with one real call.

## Checkout
PayPal checkout built and tested against a local stand-in; closed until the owner adds sandbox keys and confirms the direct-sale readiness items (OWNER_ACTIONS 4.2, 4.3a). BillDesk routing ready, adapter after approval.

## Catalogue
Feed importer live (Admin → Feeds). **Known limit:** the opportunity score (S9) gives 0 for customer demand until the site has search/traffic data, so imported products may stay in `research` below the 70 threshold at launch. The threshold is editable (PATCH /admin/targets/publish_threshold); decide with the owner before lowering it.

## Cuelinks (13 Dec)
API v3 live-verified 13 Dec (owner's self-test, all checks passed); programme is `integrated`, so A19 converts links and A47 syncs transactions. Amazon India is not affiliated on this channel; use Cuelinks merchants that are, or Amazon Associates directly. Next: feeds tied to the Cuelinks programme, and AFFILIATE_ENABLED=true.

## In progress / next (in order)
1. ~~Product importers~~ done (A06). ~~PayPal sandbox~~ done and verified. ~~Email~~ verified. ~~Cuelinks API~~ verified.
2. **LLM provider abstraction** + cost metering → unlocks A16, A20, A25, A40 full mode (needs `LLM_API_KEY`).
3. Getting first real products in: Amazon India + Cuelinks merchant feeds (owner adds feeds; see resume point).
4. Remaining 24 agent handlers (see AGENT_REGISTRY.md). Almost all wait on credentials, flags or approvals: LLM_API_KEY (A16, A20, A25), SMTP (A36), social tokens (A30–A35), Search Console (A24, A28), IMAP (A18), supplier accounts / dropshipping (A21, A42, A43), auto-applications (A17), permitted competitor data (A08), S3 images (A13), paid ads (A39). A38 referrals, A40 assistant and A44 returns need customer accounts / dropshipping flows first.
5. T12 review summariser and T16 coupons: need a licensed review source and approved voucher feeds (OWNER_ACTIONS).
6. Customer accounts UI (wishlists, saved comparisons, preferences), referral programme, browser extension.
7. Remaining dashboard sections (see checklist S21): many are currently covered by Overview/Agents tabs; dedicated pages still to build.
8. Hindi + other language UI, hreflang, localised URLs.
9. CI on GitHub Actions (workflow file included; runs once Actions is enabled on the repo).

## Blocked on owner (OWNER_ACTIONS.md)
Hostinger plan name + Neon + Web App setup · legal business details · affiliate applications and tax forms · PayPal · AI key · notification webhook · off-site backup storage.

## How to resume
`pnpm install && pnpm -r build`, start Postgres (with pgvector) and Redis, `pnpm db:migrate && pnpm db:seed`, then see README "Run locally". Read this file and `docs/REQUIREMENTS_CHECKLIST.md` first.
