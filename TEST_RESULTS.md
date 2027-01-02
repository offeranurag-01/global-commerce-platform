# Test results

## 31 Dec 2026 — open buying requirements and supplier sharing (S12.8, migration 0130)
- Core 179/179, web 69/69, server 22/22, api 196/196, worker 382/382, build and web type check clean.
- 2 Jan, after merging main (PRs 220 to 227): core 181/181, web 70/70, server 22/22, api 198/198, worker 388/388, build and web type check clean. Migration 0130 also applied on a local database that already had 0132. Partners see a quote only after the owner approved our price.
- Whole path in a local browser: a buyer's text with a phone number is refused, a clean one waits; a supplier's offer waits; after Show in Admin both open in public without the company's name.
- Local copy with synthetic tenders and one synthetic company: every new page opens at 390 and 1200 px; no buyer name, contact or notice link in the public pages; the notice opens only for a registered business; the catalogue prints on one page; the sourcing widget opens the assistant. A generated QR code was read back by a scanner program (zbar), not yet by a phone.
- Tender alerts and the partner results page: tested with synthetic accounts and a stand-in mail server; the tick is kept after a reload.
- Not yet verified live.

## 31 Dec 2026 — WhatsApp against the real Meta service, and the alert email fix
- LIVE, 3:58 to 3:59 PM IST: two test messages from two phones arrived in Admin, both answered from Admin, and the owner saw both replies on the phones.
- LIVE: Meta refuses an answer to a message from before the linking ("Re-engagement message"), even within 24 hours. Writing first is not proven yet (texts in review at Meta).
- LIVE, FAILED: no alert email arrived for the two test messages. Later alerts did arrive in info@ (31 Dec evening, 1 Jan), so it fails only sometimes; cause not proven. The fix is proven only when Admin shows the result of a real alert after the merge.
- Local, with the fix: api 190/190, worker 381/381 (orchestrator run apart, it needs Redis), core 173/173, web 67/67, server 22/22, typecheck and build clean. The new Admin line was compiled, not opened in a browser.
## 1 Jan 2027 — buyers read that quotes come through BuySense
- Text only, five places. Build clean, web 67/67, api 189/189 (worker, core and server not run: not touched).
- Not yet verified live.
## 31 Dec 2026 — 20 new plant and gift items, plant prices +20% (no migration)
- core 175/175, web 68/68, api india-checkout and affiliate 26/26 on a local Postgres, build and typecheck clean. The other api tests and the worker tests were not run.
- Local browser: /our-products shows 39 plant items at the new prices, every photo loads, no studio name in the page; the affiliates' page lists the new items. Not live yet.

## 31 Dec 2026 — private deals through BuySense
- core 177/177, api 172/172, worker 382 (one failed first: the word "for" matched a wrong request; fixed, those files re-run green), typecheck and build clean. Mail content read in tests with a fake mail server; not seen with a real buyer yet.

## 30 Dec 2026 — social post wording covers every trade (no migration)
- worker 377/377 on a local Postgres and Redis, worker type check and full build clean. The core, web, api and server suites were not run locally; no file of theirs changed.
- Not yet verified live: the wording shows in the first automatic posts after the deploy.
## 29 Dec 2026 — WhatsApp messages in Admin (migration 0128, off by default)
  30 Dec: whatsapp 11 of 11 and India checkout 8 of 8 (api), core 161 of 161, build clean; stand-in for Meta, not the real service.
- 31 Dec, after merging main (PR 218): core 173/173, web 67/67, api 189/189, server 22/22, worker 381/381, build clean. Admin tab opened in a local browser with synthetic people: a message in, a reply, "Finish linking", a first message refused without consent and sent with it. On a phone screen the list was too wide; fixed. Meta was a stand-in.
- 29 Dec: Build clean; core 160/160, web 64/64; api: whatsapp 8/8, india-checkout 8/8, api 33/33 on a local Postgres. The other api tests and the worker tests were not run.
- Meta was a local stand-in. Nothing was sent to or received from the real WhatsApp. The Admin tab was compiled, not opened in a browser.

## 31 Dec 2026 — a clearer confirm step after a quote request
- After merging main: core 170/170, web 67/67, server 22/22, api 176/176, worker 377/377, build clean.
- Local copy at 390 and 1280 px with a stand-in answer from the request API: the heading, the address and the spam hint show, and are on the screen after sending; when the email could not be sent the old text shows. No real email was sent.
- Live 31 Dec, 2:19 PM IST: the new text is in the page files buysense.online serves, main pages 200. The step itself was not seen live, because that needs a real request.

## 30 Dec 2026 — the assistant is offered before the quote form on phones
- Build clean, web 64/64. Local copy: at 390 px the link shows above the form (463 px from the top; the old button was at 1,548 px) and opens /business/assistant; at 1280 px it is hidden and the side button stays. No page errors, no sideways scroll.
- Not yet verified live.

## 29 Dec 2026 — purchasing opportunity newsletter
- Build clean; web 64/64, server 22/22, api 165/165 (3 new in opportunities.int.test.ts, against a stand-in mailbox), worker 366/366 (orchestrator file re-run after starting Redis). Local copy at 1280 and 390 px: page opens, no sideways scroll; without a mailbox the form says "Email sign-up is not available yet."
- Not verified: a real confirmation email and a real issue. Not yet live.

## 29 Dec 2026 — affiliate recruiting posts (migration 0127, D21)
- `affiliate-recruit-posts.int.test.ts` 2/2, `service-reels` and `post-priority` still pass (8/8 in 3 files); `pnpm build` clean. Meta is a stand-in in these tests: no real Facebook or Instagram post is claimed.
## 29 Dec 2026 — AI phone calls reach the owner by email (no migration)
- apps/api 167/167 on a local Postgres; after that one more case and a small change (web addresses in the call text never become links): phone-call.int.test.ts 6/6; api type check clean. The core, web, worker and server suites were not run locally.
- Tested with synthetic calls shaped after Bolna's documentation. Not yet tested with a real message from Bolna, and not yet verified live.
## 29 Dec 2026 — clean product texts in search results (no migration)
- After merging main (PRs 202, 205): core 161/161, web 67/67, api 162/162, worker 367/367, server 22/22. Typecheck and full build clean. One new worker test failed at first on its own clock setup and was corrected.
- Checked against the 140 live product descriptions: 120 stored texts were raw, 0 after the change; texts shared by several products fell from 29 products to 2.
- The shorter request form was tried again after the merge at 360, 390 and 1280 px; a service request without a number is sent as 1 service. Not yet verified live.

## 29 Dec 2026 — shorter quote request form, honest visitor counts (no migration)
- core 157/157, web 67/67, api 162/162, worker 366/366, server 22/22. Typecheck and full build clean.
- New tests: country from the time zone (7 countries, and none for UTC); a browser signed in to Admin is not counted by the form steps or the page counter; form steps by country in the Admin evidence.
- Local browser at 360, 390 and 1280 px: no sideways scroll, no "Ask AI" over the form, one main button, the same payload sent, a restored draft opens "More details" and is not counted as a new start, a Lagos device counted as NG.
- Not yet verified live.

## 29 Dec 2026 — partner items stay on sale between slices (no migration)
- core 157/157, web 64/64, api 162/162, worker 366/366, server 22/22. Typecheck and full build clean (exit codes checked).
- New test: a feed of 6 rows read 2 at a time; the items outside the slice get the new price, stock and date, a disabled item stays disabled, and no item is created.
- Local timing with 18,393 offers: 0.6 s, longest pause of the shared process 2 ms.

## 28 Dec 2026 — the purchasing assistant takes services too
- core 155/155, web 64/64, server 22/22, api 162/162, worker 364/364. Build clean. Local copy at 1280 and 390 px: "Daily cleaning services for our office in Mumbai, from 1 February" opens the assistant, nothing is reported missing, the request goes out as 1 service, IN, 1 Feb 2027; no page errors, no sideways scroll. The number stays required for goods.
- 29 Dec, after merging main (final version): core 158/158, web 64/64, server 22/22, api 162/162, worker 366/366, build clean.
- Live 29 Dec, 12:55 PM IST: an office cleaning search opens the assistant; "car service near me" and "200 watt speaker" stay in the shop; the form offers the unit "service". No AI reading or request was made on the live site.

## 29 Dec 2026 — consultant terms version 2026-12-29
- `pnpm build` clean; core 157/157, web 64/64, api consultant + affiliate files 22/22 on a local Postgres. The other API and worker tests run in CI.
- CI on the first push failed one server test (copy guard, missing build-info.json). Cause: the test picked a random port that can already be in use as an outgoing port, and the server then exits (reproduced locally with a port taken that way). The test now picks a free port below that range.
- Local pages: /partners/consultants shows version 2026-12-29 and no "72 hours"; /affiliates shows the business buyer box at 1280 and 390 px, no sideways scroll. The box in the signed-in affiliate panel was not opened in a browser.

## 29 Dec 2026 — service reels for 1 to 7 January (migration 0120)
- apps/worker: service-reels, post-priority, video and growth-marketing 23/23 on a local Postgres. The full suites were not run locally.
- All 14 files are 1080x1920 H.264 with AAC sound, 16 to 22 seconds, about -15 LUFS. The 9 linked pages answer 200.
- Not yet verified live.

## 28 Dec 2026 — one price list per store in each country
- `pnpm build` clean; worker type check clean; `apps/worker/test/discovery.int.test.ts` 8/8 on a local Postgres, including the new case (foreign feed kept while it is the store's only price list, taken off sale once local prices are active). The full suites were not run locally.
- Live read before the change, 28 Dec 6:22 PM IST: the scanner store has 30 USD, 26 EUR and 4 CAD offers in the US shop (items matched by title). The UK shop's EUR/USD store has no GBP offer, so it is unaffected.

## 28 Dec 2026 — phone view and clearer shop items (no migration)
- core 157/157, web 64/64, api 162/162, worker 364/364, server 22/22. Typecheck and full build clean (exit codes checked).
- Read live before the fix, 28 Dec, 360 x 740 phone: dropdowns and text boxes 14px; the analytics question was 132 px tall and covered the first field of /rfq/new, which started at 610 px. Local copy after: no field under 16px on 4 pages, question 94 px tall, first field at 511 to 561 px and clear of it, no sideways scroll.
- Speed read live on 10 pages with a slowed phone connection: main text in 0.7 to 2.0 s. The weight of supplier photos was not checked.
- Not yet verified live.

## 27 Dec 2026 — distinct plant names (no migration)
- core india-shop 5/5 (GST groups unchanged) and web 64/64 (names unique, page addresses unchanged). Build clean. The full api, core and worker suites were not run here. Not yet verified live.

## 27 Dec 2026 — sign-up from every country, affiliate codes on Indian orders (migration 0119)
- core 154/154, web 64/64, api 162/162, worker 363/363, server 22/22. Typecheck and full build clean (exit codes checked).
- Read live before the fix, 27 Dec: the sign-up form offered 24 countries with the United States chosen; the affiliate form offered countries we don't work with. In the code, the India checkout never kept an affiliate code.
- Not yet verified live. The India affiliate credit is proven only against the local stand-in for Cashfree.

## 27 Dec 2026 — purchasing assistant: right visitors, easier to find
- core 153/153, web 64/64, server 22/22, api 159/159, worker 361/361. Build clean. Local copy at 1280 and 390 px: shoppers stay on /assistant, trade wording redirects, the three new links open the assistant, no page errors, no sideways scroll.
- Before, checked 27 Dec with the live version of the rule: "200 watt speaker", "1000 piece puzzle", "32gb usb drive", "24 pack pens", "100 led string lights" and "2026 calendar" were all taken for business purchases. Requests posted by businesses 25-27 Dec: 0. Live, 27 Dec 1:23 PM IST (PR 195): "200 watt speaker", "1000 piece puzzle", "32gb usb drive" and "2026 calendar" stay on /assistant (200); "500 LED bulbs for a hotel", "5 tonnes basmati rice" and "need supplier for packaging boxes" redirect (307).

## 26 Dec 2026 — supplier sign-up and company pages (migration 0117)
- core 145/145, web 64/64, api 156/156, worker 358/358. Build clean. Local copy: both old addresses redirect, the company reaches the request form's submission, the open needs line reads correctly.
- Read live before the fix, 26 Dec: /supplier/register and /business/rfq answered 404; /supplier showed one total of 603, of which 602 were public tenders and 1 was our own test request.
- Not yet verified live.

## 26 Dec 2026 — Withdrawn supplier product
- worker suppliers.int 14/14 (new: a withdrawn item comes off sale and the rest is imported; any other refusal still fails the run and changes nothing), shopping-agents.int 8/8. Full build clean. The full suites were not run here. Not yet verified live.
## 25 Dec 2026 — free purchasing assistant for businesses
- core 149/149, web 62/62, api 158/158, worker 350/350, server 12/12. Build clean. Browser check on a local copy at 1280 and 390 px: a trade-size question on /assistant opens the assistant, the form is filled in, answers travel with the request, no page errors, no sideways scroll.
- The AI answer was a stand-in (no key here): reading quality and real cost per use are not proven until one live reading.
- Live, 26 Dec 7:04 PM IST (PR 187): /business/assistant 200. One real AI reading of "600 kg neem leaf powder, food grade, delivered to Dubai by 30 January": product, 600 kg, Dubai (AE), 30 Jan 2027 and "Food grade" all right, 3 sensible questions, readBy ai, 3.4 s; nothing sent. Trade-size question on /assistant redirects. Cost per reading not read yet (Admin, A41).
- Before, read on the live site 25 Dec: "600 kg neem leaf powder ... Dubai" on /assistant gave a cooking spoon, a dog bowl and a bottle warmer; "200 office chairs ... Nairobi" gave a car storage bag and a massager.

## 25 Dec 2026 — Product Finder paging
- worker shopping-agents.int 8/8 (new: skips items already on the site, next page, back to the first page, daily limit). Core, db and worker compile. The full suites run in CI. Not yet verified live.

## 25 Dec 2026 — request form units, first answer, browser titles
- core 141/141, web 59/59, worker 343/343, api 156/156. Build clean.
- Local browser check at 375 and 1200 px: the unit is sent with the request, comes back with the saved draft, and the page does not scroll sideways.
- Not yet verified live. Before, read live on 25 Dec: one product page had the browser title "2 Wall-mounted Bathroom Shelves, Banned From Amazon". The first answer has never run for a real buyer (0 confirmed requests known).

## 25 Dec 2026 — gap fixes (migration 0109)
- core 133/133, web 52/52, worker 336/336, api 146/146, server 12/12; one api test for archived guides added afterwards, its file 10/10. Build clean.
- Before the fix, read from the live site on 25 Dec: 33 published guides, their products in 4 categories (Jewellery, Women's clothing, Fashion accessories, Cookware).
- Local copy of the built site: an archived guide answers 308 to the kept one, an unknown one 404; titles, canonicals, descriptions and the draft line checked on 7 pages.
- Not yet verified live. The slow wake-up (500 after 15.6 s, then 200) was seen once from outside; the cause is inferred from the 15 s connection limit, not read from the server log.

## 24 Dec 2026 — D22m named sender
- apps/worker/test/d22m-named-sender.int.test.ts: 3/3 pass. With packages/core and packages/db freshly built, outreach, buyer-outreach, referral-apply and d22m together: 53/53 pass (an earlier referral-apply failure came from a stale local core build, not this change). Worker tsc clean. Live: not yet verified.

## 24 Dec 2026 — D22l address checks, food pitch, focus countries
- apps/worker/test/d22l-address-pitch-focus.int.test.ts: 7/7 (placeholder, image, hash, role and disposable addresses rejected, real boxes kept; "not monitored" = auto-reply; food importer gets the food pitch with CIN and DPIIT; non-food company gets its own trade; stated need still leads; focus list used in at most half of the 18 daily buyer search hours in IN (floor: the rest keeps sectors and exploration), not in NG or with an empty list).
- Worker suite: 309/309 passed (53 files). Live not yet verified.

## 24 Dec 2026 — Buyer emails follow the evidence (D22k)
- apps/worker/test/d22k-proven-first.int.test.ts 5/5: guard halves general first emails at 4% bounces and pauses them at 6% (proven leads still go); asked-now leads take 12 of 24 slots in one country, general goes to another country; opt-outs within 2 minutes counted apart; while the US is held a working country is crawled before US companies and refills read 6 pages instead of 3.
- apps/worker/test/buyer-need-split.int.test.ts updated: proven first (4 of 6), general the rest.
- Worker 298/298, core 125/125. Live effect not yet verified: check A37's provenFirst, generalFirst and generalBounceGuard after deploy.

## 23 Dec 2026 — Holiday sending calendar (D22j)
- packages/core/test/business-holidays.test.ts 4/4 and apps/worker/test/holiday-calendar.int.test.ts 1/1: US held 22 Dec-1 Jan, 20 US on 2 Jan; GB only public holidays (Boxing Day substitute 28 Dec) and season weekends; IN/Gulf/SE Asia unaffected.
- Worker 282/282, core 122/122.

## 23 Dec 2026 — Buyer email audit fixes (D22i)
- apps/worker/test/audit-fixes.int.test.ts 4/4: testing only for makers, "OPTIMUS ARMS LLC" excluded (robotic arms and pub names not), 6 audit local-service tenders skipped and 5 goods tenders kept, follow-ups held for 3 wrong leads while 2 right ones go.
- Worker 281/281, core 118/118.

## 23 Dec 2026 — Honest supplier welcome email (D22h)
- apps/worker/test/supplier-welcome.int.test.ts (2): requests vs public-source companies worded differently; "app"/"system"/"design" no longer match apparel, IT hardware or agencies; whole-word matching keeps real fits (AI teacher training → school).

## 23 Dec 2026 — Supplier emails lead with real demand (D22g)
- apps/worker/test/supplier-demand.int.test.ts (6): wording per demand kind (request, tender with notice link, buying sign never worded as a request, no-demand fallback), openDemand reads RFQs/tenders/asked/awarded and skips unconfirmed, closing, old and excluded-trade items; broad-word matches rejected; A37 sends the demand-led email first.
- apps/api/test/supplier.int.test.ts: /supplier/open-requests counts requests only (no contracts won, no closing tenders, no tender duplicates).
- Worker 276/276, API 120/120, tsc clean (core, db, worker, api, web).

## 23 Dec 2026 — Sales agents per country (D22f)
- Worker 267/267 and API 119/119 pass locally (Postgres 16). New: admin agent import (own-site email, country rules, owner-outbox/outreach-log/opt-out duplicates skipped), stop suppression, partner email with country needs, partnerCountryNeeds from open tenders, Wikidata forwarders/agents filed as partners.
- Live: not deployed yet.

## 23 Dec 2026 — 0.12.42 Open tenders
- Local (Postgres 16): worker 263/263 (new open-tenders: open/closed/portal/free-mail filter; real Contracts Finder tender page fixture saved 23 Dec gives 37 open, 30 with buyer email; registry gzip JSON-lines stream; one lead per buyer org, tender email wording), api 116/116, web tsc clean.
- Live (sandbox) 23 Dec ~08:30 UTC: Contracts Finder stages=tender, last 7 days = 45 notices (22 services, 11 goods, 4 works open 3+ days). data.open-contracting.org downloads redirect to a host the sandbox blocks: not tested live.

## 23 Dec 2026 — 0.12.41 Winners and country spread
- Local (Postgres 16): worker 259/259 (new award-sites-country-spread: postcode/candidates, site accepted only with name + postcode, wrong postcode rejected, US capped at 25% with others filled), api 116/116, web tsc clean. Live effect not yet measured.

## 23 Dec 2026 — 0.12.40 Honest timing
- Local (Postgres 16): worker 256/256, api 116/116, web tsc clean. Tests now require "24-48 hours" and forbid "72 hours" in buyer, partner, award and consultant emails, and check a saved campaign subject is softened.

## 23 Dec 2026 — 0.12.39 Proof of need, 50/50 split
- Local (Postgres 16): worker 255/255 (new buyer-need-split: share maths, asked email, alternating half/half with countries in turn, shortfall to general, item 14, migration columns), api 116/116, web tsc clean. Live split not yet measured.

## 23 Dec 2026 — 0.12.38 Business pages
- Local (Postgres 16): new api business-pages (2) and worker supplier-welcome (1) pass; full suites below in the PR. Live pages not yet checked.

## 22 Dec 2026 — 0.12.37 Free sources first
- Local (Postgres 16): worker 251/251, api 114/114. New: buyer replies matched to collected companies with no AI call; fallback pays only for a reply nothing fits; 'off' refuses web search for A37 and allows A63; contract winner site from Wikidata then email from the crawler, no AI; A20 fallback pays only for countries without a free source. Live behaviour not yet checked (owner's Chrome offline).

## 22 Dec 2026 — 0.12.25 Crawling, NAICS words, bounces, overpaying check
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **199 / 199 pass**; root build pass | NAICS code to words, catch-alls dropped; supplier and buyer emails show "fabricated metal products"/"restaurants and food service", never NAICS; bounce report 5.x.x for our recipient suppressed, 4.x.x and strangers ignored |
| `apps/api` divisions | **10 / 10 pass** | overpaying check: saving only from a cheaper real offer in the same currency, none invented, RFQ link carries product/qty/price to beat |

## 21 Dec 2026 — 0.12.24 Personalised emails
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **190 / 190 pass**; root build pass | A/B split ~50/50 and stable per company, invoice offer wording (72 h, no verification clause), follow-up keeps variant, non-campaign sends tagged; RFQ-matched seller gets the buyer-enquiry email; subject and opener name the buyer's items; follow-up keeps the item; industry wording when only the industry is known; generic only with nothing known; supplier subject names their products |

## 21 Dec 2026 — 0.12.23 Consultants daily
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **187 / 187 pass**; root build pass | 6 partner search hours every day; consultants, customs brokers, forwarders and sales agents all in rotation; buyer hours still a different trade sector each; openFocus returns the partner focus at 07 UTC |

## 21 Dec 2026 — 0.12.22 Maximum outreach
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **187 / 187 pass** | migration sets 600/day buyers, 200/day suppliers, reserve 200; hard ceiling 600; holds still cap; sending window includes Saturday; RFQ "kraft paper" adds only the buyer that sells it as supplier prospect (A37-rfq-match), once per RFQ; report line shows fresh addresses vs 1,000 floor |
| `@gacp/api` 113, `@gacp/core` 109 | pass | clean build |

## 21 Dec 2026 — 0.12.21 Every trade and item
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **186 / 186 pass** | buyer segment = one of 56 trade sectors (machinery, software, AI agents, services, raw materials, food), different every hour; third AI turn = trade sector not campaign; report item 12 search breadth |
| `@gacp/core` 109, `@gacp/api` 113, `@gacp/web` 33, `@gacp/server` 9 | pass | clean build |

## 21 Dec 2026 — 0.12.20 Registering as
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` | **113 / 113 pass** | registering-as stored; next step per kind (supplier → /supplier, consultant → /partners/consultants, business → /rfq/new, customer → none); unknown kind refused |
| `@gacp/core` 109, `@gacp/worker` 186, `@gacp/web` 33, `@gacp/server` 9 | pass | clean build |

## 21 Dec 2026 — 0.12.19 Consultant programme
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` | **112 / 112 pass** | plain requirement without RFQ linked to consultant, A41 task, ack only to consultant; consultant sign-up needs current terms, honeypot; code + owner action + welcome email (72 h, no "20 minutes"); repeat email never reveals the code; RFQ with ?ref links consultant, unknown/rejected codes ignored; admin verify needs a note, closes owner action, emails |
| `@gacp/core` | **109 / 109 pass** | consultant terms have no fixed % (share agreed in writing per deal) |
| `@gacp/worker` | **186 / 186 pass** | channel-partner email invites to /partners/consultants, no %, 72 hours |
| `@gacp/web` 33, `@gacp/server` 9 | pass | clean build |

## 21 Dec 2026 — 0.12.18 Contact discovery first
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **186 / 186 pass** | contact links found on the home page (same site only, no files); email found on a linked "get in touch" page; report item 11 with STARVED flag |
| `@gacp/core` 107, `@gacp/api` 108, `@gacp/web` 33, `@gacp/server` 9 | pass | clean build |

## 21 Dec 2026 — 0.12.17 No fixed products or services
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **185 / 185 pass** | demand topics from failed searches + CJ not_found gaps (not found-in-stock searches, not open gaps); A37 rotation demand/explore; any Wikidata industry is a buyer; SAM sector buyers, no government/schools |
| `@gacp/core` 107, `@gacp/api` 108, `@gacp/web` 33, `@gacp/server` 9 | pass | clean build |

## 21 Dec 2026 — 0.12.16 Crawler companies turn into emails
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **183 / 183 pass** | A57 never pauses A37, A25 still paused; A37 share used → crawler still runs and its buyer becomes a prospect with no AI call; buyers and suppliers take turns in the crawl (parallel); new buyer NAICS (722, 445, 456, 5415, 236) |
| `@gacp/core` 107, `@gacp/api` 108, `@gacp/web` 33, `@gacp/server` 9 | pass | clean build |

## 21 Dec 2026 — 0.12.15 Supplier terms per project
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` | **107 / 107 pass** | 2026-12-21 is current from 21 Dec, 2027-01-01 withdrawn, no "%" anywhere in the contract text, other clauses identical; RFQ fee = fee on the request; Business only with written fee 0.5-10%; supplier-only schedule never public |
| `@gacp/api` | **108 / 108 pass** | new supplier sees per-project terms; verify without any fee; deal fee 5% accepted, 12% refused; RFQ % refused (set per request); 2026 supplier keeps its ranges |
| `@gacp/worker` 181, `@gacp/web` 33, `@gacp/server` 9 | pass | clean build |

## 21 Dec 2026 — 0.12.14 A37 around the clock
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **181 / 181 pass** (clean build) | send window (weekdays 06-22 UTC); outside it buyer outreach sends nothing; migration 0064 sets A37 hourly |
| `@gacp/core` 107, `@gacp/api` 108, `@gacp/server` 9 | pass | |

## 21 Dec 2026 — 0.12.13 Buyer discovery for campaigns
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **179 / 179 pass** (clean build) | campaign match on shared product word (not generic words, not other countries); campaign short of prospects gets a search, a full one doesn't; AI-reported email accepted only when the fetched https page shows it |
| `@gacp/api` 108/108 | pass | |

## 19 Dec 2026 — 0.12.12 Shorter outreach copy
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **176 / 176 pass** (clean build) | buyer and supplier first emails contain "What we do for you" / "What we need from you"; honesty, opt-out, address unchanged. Manual: nodemailer stream transport output is multipart/alternative (text/plain + text/html), no Content-Disposition: attachment |

## 19 Dec 2026 — 0.12.11 Formatted HTML emails
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **176 / 176 pass** (clean build) | outreach HTML has bold, button link, numbered list, escaped names, opt-out in footer; plain-text fallback has no markup and spells out buttons; plainOnly; javascript: links never become buttons; sendMail sends text + html |
| `@gacp/api` 108/108 | pass | |

## 19 Dec 2026 — 0.12.10 Send email from info@
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **173 / 173 pass** (clean build) | email validation (one to, ≤5 cc, one-line subject); script queues + audits; outbox sends with cc, logs kind owner_message, skips opted-out, no resend |
| `@gacp/api` 108/108, `@gacp/core` 107/107 | pass | |

## 19 Dec 2026 — 0.12.9 supplier verification + emails
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` | **108 / 108 pass** (clean build) | registration thank-you email sent to the supplier |
| `@gacp/worker` | **172 / 172 pass** | add-supplier: off-domain email needs an https source page on the company's host |
| `@gacp/web` | 33 / 33 pass | |

## 19 Dec 2026 — 0.12.8 Buyer campaign workflow
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **172 / 172 pass** (clean build) | campaign validation (countries, no EU, no links, dates, id, max 6); script run against Postgres replaces by id, keeps other campaigns, audits |

## 18 Dec 2026 — 0.12.6 fee per RFQ + supplier form fixes
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` | **107 / 107 pass** (clean build) | terms 2026-12-18 per-request RFQ fee wording and limits; world country list, regions, name parsing |
| `@gacp/api` | **108 / 108 pass** (after merging main) | fee set/lowered per RFQ, quote refused without fee, fee kept on quote and used for commission; country must be ISO, region ship-to (53 countries); PDF/.xls stored with signature check, owner action, admin download (attachment), mark added |
| `@gacp/worker` | **171 / 171 pass** | owner action per RFQ without fee; alerts only for RFQs with a fee |
| `@gacp/web` 33/33, `@gacp/server` 9/9 | pass | |
| Browser check (Playwright, local) | "ind" → India (IN) submitted as IN; "Europe" region + Canada → 51 codes; screenshot reviewed | |
| .xlsx → CSV (read-excel-file, openpyxl file) | 2 rows parsed by parseCatalog with quotes and commas intact | |
## 18 Dec 2026 — 0.12.5 Admin → Directory
| Suite | Result | Covers |
|---|---|---|
| `apps/api/test/directory.int.test.ts` | **5 / 5 pass** (Postgres 16 + pgvector) | admin-only; per-division counts exclude synthetic orders and suppliers-as-customers; search (literal %), filters, unknown filter/list → 400/404, paging; details (decrypted address, outreach emails, RFQ); audit rows; CSV formula escaping + export audit |
| `apps/web` typecheck | pass | Directory tab |
| Local render (Next dev + API, Playwright) | summary, list and record view rendered with test rows | |

## 18 Dec 2026 — 0.12.4 SAM fix, testing-lab invite, Add supplier
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **170 / 170 pass** (clean build) | services invite (no wholesale wording, no partner claim, opt-out); add-supplier validation (own domain, https, no EU, kind); script insert + audit; owner-named lab invited before a newer crawler find |
| SAM workflow steps, local | nested zip unpacked → 3 lines scanned, 1 picked; empty input exits 1 | |
| SAM live run 18 Dec 08:35 UTC (before fix) | download OK (150,655,846 bytes, key works); 0 rows read (nested zip) | |

## 18 Dec 2026 — 0.12.3 SAM.gov import + supplier price-list links
Clean build (`rm -rf */dist && pnpm -s build`) pass.
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` | **102 / 102 pass** | |
| `@gacp/worker` | **168 / 168 pass** (Redis up) | SAM extract parse/NAICS classify/host filter; sources take turns; SAM evidence link |
| `@gacp/api` integration | **100 / 100 pass** | price-list link: http, private host, credentials refused before any fetch; HTML refused; redirect to private host refused; Google-Sheets-style redirect followed; rows saved; daily due sync picks up a new price after 23 h; remove link; audit |
| `@gacp/web` | **33 / 33 pass** | |
| SAM import script, local | 1 row inserted from a sample extract line, dry run prints counts | live run waits for SAM_API_KEY |

## 18 Dec 2026 — 0.12.1 extension on any website
| Suite | Result | Covers |
|---|---|---|
| `@gacp/web` | **32 / 32 pass** | TLD country, product-page detection on unknown sites, close-match score, manifest (storage + activeTab, all sites, buysense.online excluded) |
| `@gacp/api` integration | **99 / 99 pass** | research request: validation, keyword, product_gaps requests counter, expected time |
| Chromium (Playwright, extension loaded) | pass | service worker starts; on an unknown shop's product page the panel shows "comparison coming" with the expected time |

## 18 Dec 2026 — 0.12.0 growth features
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` | **102 / 102 pass** | delivered total + sort, landed cost and quote comparison, widget registry |
| `@gacp/web` | **30 / 30 pass**; `next build` pass | extension helpers (hosts, query, prices, JSON-LD), manifest permissions, zip version, widget loader origin check, only /embed frameable, OpenAPI paths, n8n templates |
| `@gacp/api` integration | **98 / 98 pass** + MCP SDK client 4 / 4 | Price Watch brand/country/days/source + email text, 'api' source only via API, MCP create_price_watch |
| `@gacp/worker` | **155 pass, 11 skipped**; orchestrator 11 / 11 with Redis | A40 brand filter, country/expiry in email |
| `apps/server` | **9 / 9 pass** | /embed frame-ancestors *, everything else 'none' |
| Local smoke | /widgets, /watch, /extension, /developers/integrations, /embed/* 200; X-Frame-Options DENY except /embed | |

## 18 Dec 2026 — 0.9.18 buyer email campaigns (with 0.9.17)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **154 pass, 11 skipped / 165**, then orchestrator 11/11 after Redis restart; root build pass | campaign dates, matching by segment and country, partners excluded, campaign prospects first, subject/opening/opt-out, tags, follow-up keeps campaign, per-campaign replies/opt-outs/RFQs |
| `@gacp/api` integration | **97 / 97 pass** | campaign setter: admin only, outreach countries only (no EU), no links, unique ids, dates; summary shows campaigns |
| `@gacp/core` | **97 / 97 pass** | |
| `@gacp/web` | **20 / 20 pass** | |

## 17 Dec 2026 — 0.9.17 supplier terms version 2027-01-01
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` | **97 / 97 pass**; root build pass | version switch on 1 Jan, advance notice, approved rates and floor, other clauses unchanged, suppliers keep their version, India desk fee, one fee per order, schedule-checked ranges |
| `@gacp/api` integration | **96 / 96 pass** | pinned date; new supplier accepts 2027-01-01 from 1 Jan, old version refused for new acceptances, 2026 supplier keeps its version, admin ranges per version (floor 1.5%) |
| `@gacp/web` | **20 / 20 pass** | |

## 17 Dec 2026 — 0.9.16 free company finder + mailbox split
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **163 / 163 pass**; root build pass | robots.txt rules, role emails only (no personal/free-mail), no-harvest notices, MX check, industry → role/segment, Wikidata → crawl → buyer + supplier prospects with catalogue link (faked network); 250 cap and warm-up for both streams; supplier input-sourcing line |
| `@gacp/api` integration | **95 / 95 pass** | |
| `@gacp/web` | **20 / 20 pass** | |

## 17 Dec 2026 — 0.9.15 RFQ first answer + email ramp
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **155 / 155 pass**; root build pass | first answer once per RFQ, verified catalogue first, unverified suppliers excluded/labelled, minutes recorded, honest no-match email; ramp 25→75→+5→400, ceiling 500, held cap; hold + owner action on >3% bounces; spam reply = complaint |
| `@gacp/api` integration | **95 / 95 pass** | |
| `@gacp/web` | **20 / 20 pass** | |

## 17 Dec 2026 — 0.9.14 GMV strategy (divisions part)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **150 / 150 pass**; root build pass | US half of runs, only US/GB/CA/AU/AE/SG, 7 categories + partners every 4th day; pilot and partner emails; India supplier turn |
| `@gacp/api` integration | **95 / 95 pass** | GMV confirm needs PO/invoice/supplier confirmation + reference, once, audited |
| `@gacp/web` | **20 / 20 pass** | |

## 17 Dec 2026 — 0.9.13 GMV + high-ticket buyer focus
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` | **149 / 149 pass**; root build pass | GMV counts paid shop orders net of processed refunds and paid RFQ orders net of refunds; excludes synthetic, cancelled/refunded and unpaid; report item 11 says "NOT revenue" |

## 17 Dec 2026 — 0.9.12 division revenue view
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` integration | **94 / 94 pass** | expected (not revenue) until paid + delivered + 30 days; refund nets the commission; refund capped at goods value; delivered can't be cancelled; synthetic excluded; audited |
| `@gacp/worker` | **147 / 147 pass** | |
| `@gacp/web` | **20 / 20 pass**; root build pass | |

## 17 Dec 2026 — 0.9.11 supplier terms + buyer outreach (owner items 8, 6)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` unit | **83 / 83 pass** | supplier-terms.test.ts: approved rates inside ranges, published text carries the approved decisions, no commission before acceptance of the current version, agreed rate overrides with reference, out-of-range rate refused |
| `@gacp/api` integration | **93 / 93 pass** | quoting blocked until terms accepted; acceptance checks version and tick, audited; commission 1% of goods value stored on the accepted quote and in the owner action; shop listing needs terms; admin agreed rates only inside ranges with a written-agreement note |
| `@gacp/worker` integration | **147 / 147 pass** (26 files) | buyer-outreach.int.test.ts: settings (25/day, 1 follow-up, 8 countries, no EU), honest email with opt-out and postal address, only allowed countries, cap, separate from supplier counts, one follow-up only, reply/stop suppresses, pause |
| `@gacp/web` | **20 / 20 pass**; root build pass | |

## 17 Dec 2026 — 0.9.10 RFQ alerts for verified suppliers (owner item 4)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` integration | **141 / 141 pass** (25 files) | matching by ships-to and category/catalogue words; one digest a day; only verified suppliers with alerts on; unconfirmed RFQs left out; no buyer email, company or budget |
| `@gacp/api` integration | **92 / 92 pass** | PUT /supplier/alerts on/off |
| `@gacp/web` | **20 / 20 pass**; root build pass | |

## 17 Dec 2026 — 0.9.9 pricing plan step 1
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` unit | **79 / 79 pass** | owner prices; paid plans never live without approval; one fee per transaction (RFQ vs Business, savings replaces commission); out-of-range rates and missing agreements refused; 30-day review |
| `@gacp/api` divisions | **8 / 8 pass** | GET /pricing statuses before and after pricing_live |
| `@gacp/worker` procurement | **4 / 4 pass** | A61 pricing review once per 30 days, real numbers, no price change |
| `@gacp/web` | **20 / 20 pass**; root build pass | /pricing renders per request |

## 17 Dec 2026 — 0.9.8 US supplier items in the shop (owner item 10)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` integration | **91 / 91 pass** | eligibility rules; agreement note + verified status required; 2 of 5 items imported as pending US dropship offers at price 0 with supplier cost + US shipping (A15 prices); re-upload updates cost and withdraws dropped items; off withdraws all; audited |
| `@gacp/worker` integration | **138 / 138 pass** | A42 unchanged behaviour with supplier/SKU in the late-order action |
| `@gacp/web` | **20 / 20 pass**, typecheck pass | |

## 17 Dec 2026 — 0.9.7 suppliers worldwide
| Suite | Result | Covers |
|---|---|---|
| `@gacp/worker` integration | **138 / 138 pass** (24 files) | worldwide vs US email wording; A20 rotation covers all 12 regions × kinds, dropship stays US; existing A37 cap/follow-up/opt-out suite unchanged |
| `@gacp/core` unit | **70 / 70 pass** | |

## 17 Dec 2026 — 0.9.6 quotation PDF upload + export (owner item 12)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` integration | **88 / 88 pass** | PDF built in the test → text returned (1 page, numbers intact); non-PDF, JSON body, blank (scan-like), broken PDF → 400 with plain messages; >5 MB → 413 |
| `@gacp/web` | **20 / 20 pass**, typecheck pass | comparisonCsv: rank order, quoting, totals, formula cells neutralised |
| Root `pnpm -s build` | pass | |

## 17 Dec 2026 — 0.9.5 independent API and MCP test (owner item 9)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` integration | **87 / 87 pass** (8 files) | New mcp-client suite (4 tests): official MCP SDK client over real HTTP (initialize, tools/list, all read tools, error result, no-key refusal); REST over HTTP; the live smoke script run against a test server passes |
| Root `pnpm -s build` | pass | |
| Live | unauthenticated checks ready; keyed checks need an owner key | `node apps/api/scripts/api-smoke.mjs` (add `BUYSENSE_API_KEY=…` for the full run) |

## 17 Dec 2026 — 0.8.0 AI shopping agents (Node 22, PostgreSQL 16 + pgvector, no Redis in the sandbox)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` unit | **49 / 49 pass** | 62 agents incl. A62; A60 08:30 IST test updated to the owner's 16 Dec schedule |
| `@gacp/api` integration | **48 / 48 pass** | /assistant/compare sorted real offers; /requests refused without SMTP, double opt-in, stop link, A40 queued on confirm; seller application → support inbox, honeypot; listing writer 503 without AI key |
| `@gacp/worker` integration | **110 pass, 11 skipped**; 1 file not run (needs Redis) | New shopping-agents suite: A40 emails only matches under budget with store count, never resends a product, expires at 30 days; A62 picks requests first, adds only name-matching US-warehouse items (max 2), queues A06, closes the gap when stocked, then A40 emails the shopper; gives up after 3 tries |
| `@gacp/web` | **17 / 17 pass**, typecheck and `next build` pass | /sell, /assistant, home strip, Ask AI button rendered and checked in a browser |
| Live | not yet | CJ listV2/addToMyProduct calls are stub-tested only until they run on the live site with the owner's CJ key |

_Run: 13 Dec 2026, build session 1, Node 22, PostgreSQL 16 + pgvector, Redis 7. All synthetic data used by tests is flagged `is_synthetic` and dropped after the run._

| Suite | Result | Covers |
|---|---|---|
| `@gacp/core` unit | **25 / 25 pass** | Pricing formula (20/(1−0.10−0.25)=30.77), margin vs markup, direct-sale decision, scoring profiles sum to 100, compliance override, commission-free ranking, 50,000 allocation + milestone rescaling, GTIN check digits, dedupe, affiliate link attribution, module flags default off, 60 agents registered |
| `@gacp/worker` integration | **10 / 10 pass** | 60 agents synced, unimplemented shown `disabled`; no duplicate schedules after restart; A60 at 08:00 Asia/Kolkata; A52 health; A54 backup + `pg_restore` verification; A60 daily report; emergency pause; failure → owner action → successful retry; **50,000 synthetic products: search < 500 ms, re-import creates no duplicates, synthetic rows excluded from counts**; pending vs approved commission separation |
| `@gacp/api` integration | **11 / 11 pass** | RFC 6238 TOTP vectors; admin MFA enforced; overview from DB; agent run/pause/resume/schedule/permissions; emergency pause; owner-action continuation; catalogue search; `/go` redirect preserves `tag=store-21` and logs click; price alerts |
| `@gacp/web` unit | **5 / 5 pass** | Calculators (incl. TV size 61.48″), assistant query parser, 40 tools registered with honest status |
| `next build` | **pass** (72 pages) | All storefront, tool, policy and admin routes compile |
| `@gacp/worker` tick mode | **8 / 8 pass** | No Redis; health first; no duplicate runs in a cron window; overlapping ticks blocked by lock; next occurrence runs; run-now requests; retry with back-off then stop at limit (AC18); A54 external-backup check; emergency pause |
| `@gacp/server` integration | **6 / 6 pass** | `/api/*` and `/go/*` routed to API, other paths to website, tick endpoint rejects missing/wrong secret and runs agents with it, first-admin bootstrap never overwrites |
| `@gacp/api` checkout | **9 / 9 pass** | Closed by default with reasons; India never routed to PayPal; opens only after owner gates; affiliate offers and over-limit orders refused; server-side totals (client price ignored); idempotent create with PayPal-Request-Id; address encrypted; paid only on matching capture; amount mismatch → disputed + critical owner action; unverified webhooks ignored; verified capture webhook pays; replays ignored. Uses a local PayPal stand-in, not the real sandbox |
| `@gacp/worker` discovery (A06) | **6 / 6 pass** | Authorised CSV feed import with provenance, tracked links, price history and keyword compliance screen; re-import updates without duplicates (AC10); dropped items go stale (AC11); same GTIN from a second merchant joins the same product (AC4); affiliate offers activate only with AFFILIATE_ENABLED and a live product; supplier feeds store cost and A15 sets the price after categorisation. Network stubbed |
| Manual: single-process server | pass | Production build on one port: `/`, `/tools`, `/admin`, `/sitemap.xml`, `/api/health` = 200; authorised tick ran all due agents; 146 MB RSS |
| Manual: live local stack | pass | Home, tools, assistant, sitemap return 200; run-now tasks for A52, A57, A23, A56 succeeded; A56 filed "Business legal details needed" owner action |
| Manual: screenshots | pass | Desktop + mobile home and a tool page render on-brand (see project files) |

## 17 Dec 2026 — buyer accounts (0.7.7)
| Suite | Result | Covers |
|---|---|---|
| `@gacp/api` all integration | **64 / 64 pass** (19 new in account.int.test.ts) | Sign-up only after email code; code stored as HMAC, details encrypted; wrong code counts down, 5 tries then locked; expired code refused; codes single-use; 60 s resend wait; 6 codes/email/hour; existing email gets a notice, never a working code; wrong password sends no code; email lockout; staff accounts refused; forgot password for unknown email sends nothing; reset ends old sessions; buyer cookie rejected by admin API; orders by verified email (synthetic and unpaid drafts hidden); encrypted addresses, owner-only delete; alerts, vouchers; change password; logout; delete account |
| `@gacp/web` unit + `next build` | **17 / 17 pass**, build pass | /account, /account/login, /account/signup, /account/forgot compile |
| Manual browser run (Playwright, local server + local mail sink) | pass | Sign-up → emailed code → dashboard; add address; sign out; wrong password and wrong code messages; login with code; forgot password on a phone-size screen; old session rejected after reset. Screenshots in project files screens/account/ |

## Production checks (13 Dec 2026, Hostinger + Neon)
- buysense.online deployed as one Hostinger Web App; Neon Postgres 18.
- Agent tick: 21 agents ran, 0 failed.
- Backup workflow run 49104172572: dump, restore into scratch Postgres, encryption and A54 record all passed (first run failed on pg_dump 17 vs server 18; fixed in d734714).

- PayPal sandbox self-test run by the owner from Admin → Settings on the live site (13 Dec): ✓ authenticate, ✓ create sandbox order 8D056416ED429104X (CREATED, never approved or captured), ✓ webhook registered at https://buysense.online/api/webhooks/paypal. AC23 part 1 passed; part 2 (buyer approval + capture + webhook delivery) needs a first direct-sale product.

- Cuelinks API v3 (13 Dec, build session): client, A19 conversion and A47 sync pass 8 worker tests and 1 API self-test test against a **stubbed** Cuelinks API (token header, channel id, key hidden in errors, status mapping, other channels skipped, incremental `updated_since`, paid never regresses, suspended programme skipped). **Live (13 Dec, buysense.online, owner ran Admin → Settings → Test Cuelinks): all 4 API checks passed.** Channel 342266; ✓ GET /ping (key accepted, account currency INR); ✓ campaign search (3 campaigns match "amazon"); ✓ links/convert returned a linksredirect.com tracking link, campaign Amazon India, `affiliated=false` (Cuelinks does not pay this channel for Amazon India, so A19 will not use such links); ✓ transactions readable (0 in the last 30 days). The programme was marked `integrated` by this test.

- Email (Hostinger SMTP), live on buysense.online, deploy a365618 (13 Dec): Admin → Settings → Test email passed all 5 checks: ✓ SMTP sign-in to smtp.hostinger.com:465 as info@buysense.online, ✓ test message sent, ✓ SPF, ✓ DKIM (hostingermail-a/b/c), ✓ DMARC (`v=DMARC1; p=none; rua=mailto:info@buysense.online`). Price-alert confirm emails and support replies are now live; a real alert round trip is still to be observed.

- Awin (14 Dec, build session): 6 worker tests against a **stubbed** Awin API: env-only config, feed key never stored (placeholder, resolved at fetch; other env names refused), joined advertisers → programmes + cread.php templates without duplicates on re-sync, joined feed imported by A06 with tracked awin1.com links, transactions per advertiser (declined = reversed, unknown advertiser left for later), not-joined advertisers suspended and feeds disabled, token hidden in errors. **Live call not yet verified.**

- Admitad (14 Dec): 4 worker tests against a **stubbed** API (Basic-auth client-credentials token, ad space by domain, programmes + gotolink templates, link built for an offer, actions → ledger with cursor, suspension, secret hidden). Live not verified.
- Feed safety (14 Dec): discovery/awin/tick suites pass with the new size caps.

- **Awin live (14 Dec ~12:27–12:31 IST, buysense.online, owner ran Admin → Settings → Test and sync Awin): all checks passed.** ✓ API token: 12 joined advertisers; ✓ 12 programmes + cread.php templates saved (0 new on re-run, so no duplicates); ✓ transactions readable (0 in 7 days); ✓ feed list: 903 listed, 32 feeds of joined advertisers registered. First attempt failed because the env held the whole feed-list URL; the code now accepts a pasted URL and the key is never echoed.
- Admitad live (14 Dec 12:31 IST): ✓ client-credentials token issued; ✗ ad space auto-detect missed BUYSENSE (id 3035485). Detection widened and the error now lists the account's ad spaces; owner set `ADMITAD_WEBSITE_ID=3035485`.
- **Admitad live (14 Dec ~12:58 IST, deploy d45fbbf): all checks passed.** ✓ token; scopes granted advcampaigns_for_website, websites, statistics, deeplink_generator; ✓ ad space 3035485; ✓ 3 connected programmes visible; ✓ 3 programmes + gotolink templates saved (0 without a link); ✓ statistics readable (0 actions in 90 days). Note: this account's /websites/v2/ list returns empty with a valid token, so `ADMITAD_WEBSITE_ID` is required.
- Agent tick via Hostinger cron confirmed working 14 Dec (A52 12:52, A06 12:53 IST).

## 14 Dec 2026 — Growth and marketing agents (local, Postgres 18)
- core 43, worker 83, api 34, server 6, web 17: all pass.
- `apps/worker/test/growth-marketing.int.test.ts`: A61 targets/deal %/featured order/weak listings; A30 drafts with disclosure; A33 publishes only approved posts; A36 sends only to opted-in, only after approval; A39 drafts, creates nothing at Meta before approval, budget 10000 paise, pauses at the cap, does nothing at budget 0.
- `apps/api/test/fulfilment.int.test.ts`: newsletter double opt-in and unsubscribe, approve/reject endpoints, featured-first listing.
- Meta Graph, Instagram and Pinterest calls are tested against a local stand-in only. **Live posting and live ads are NOT yet tested**: they need the owner's tokens.

## Not yet tested (honest list)
- Docker image build and `docker compose up` on a real VPS (not used yet; Hostinger web hosting chosen).
- External integrations still unverified live: Cuelinks link conversion for an affiliated merchant and a real commission sync (API itself verified), other affiliate networks, LLM, social. PayPal sandbox and SMTP are verified (above).
- Accessibility audit (axe/Lighthouse) and cross-browser device testing.
- Outage 14 Dec ~13:48–14:35 IST (504 on all pages after deploying be77d31 with migration 0009). Fixed by 7fe02ae (listen before startup, short migration lock waits); /api/health {"ok":true} at 14:35 IST.
- **Supplier APIs live (14 Dec ~14:36 IST, deploy 7fe02ae): CJdropshipping, Printful, Printify all ✓.** Each: ✓ sign-in and product read (0 products in the account yet); ✓ cost/delivery step (nothing to price yet); ✓ supplier saved and API feed created. Cost, delivery and import paths are verified only against stubs until the owner adds products (CJ "My Products", Printful store, Printify API shop).
- 14 Dec (local, stubbed PayPal/suppliers): direct-sale end to end passes. Worker: supplier products → A10 category (Lighting, Cookware) → A15 price above cost + delivery → A09 live at threshold 40 (unknown-delivery item stays unpriced). API: checkout → mismatched capture = disputed, not paid → matching capture = paid + confirmation email → admin supplier order → tracking + shipped email → delivered → refund started. Not covered: PayPal live, supplier order placement (owner does it by hand).

## 15 Dec 2026 — 0.7.1 idle agents (A08, A13, A16, A18)
- New apps/worker/test/idle.int.test.ts (4 tests, stubbed Awin/Admitad/image hosts and IMAP): A08 spread + deal scoring and idempotence; A13 removes 404/non-image links, keeps unreachable for retry, fills alt text; A16 lists only not-joined US programmes, creates no programme rows; A18 flags partner emails only, resumes after last UID, skipped without SMTP_PASSWORD.
- Full suites: core 45, worker 91, api 35, server 6, web 17 — all pass. Live behaviour not yet verified (needs redeploy).
- A24/A28: apps/worker/test/search.int.test.ts (3 tests): service-account JWT signed RS256 and verified by the stub with the matching public key; A28 stores daily rows, submits a missing sitemap once, raises an owner action on sitemap errors; A24 classifies page-two/low-CTR queries and keeps the page with most impressions. Worker suite 94/94. Not live-verified (needs owner's key).
- Video posts: apps/worker/test/video.int.test.ts (2 tests): feed entry → FB video + IG Reel posts once, bad URLs/unknown products ignored; FB video via file_url, Reel container created once and published after status FINISHED.
- AI agents: apps/worker/test/ai.int.test.ts (4 tests, stubbed Anthropic client): A25 prompt carries only catalogue facts, foreign links stripped, disclosure added, cost recorded at Opus 5.5 rates, A26 approves, A25 publishes; A20 drops items whose site never appeared in web search results; budget cap blocks calls; JSON parsing. Full suites: core 45, worker 100, api 35, server 6, web 17. Not live-verified (needs redeploy with LLM_API_KEY).

## 15 Dec 2026 — 0.7.2 A17, A38, migration lock (local, Postgres)
- core 49, worker 103, api 37, server 6, web 17: all pass.
- A17 (stubbed Admitad API): missing manage_advcampaigns scope → owner action, nothing joined; with scope: joins 2 of 3 eligible at limit 2; skips joined, social-forbidden, non-US and unpublished-rules programmes; daily limit respected; kill switch works. NOT yet tested against the real Admitad API (needs the scope on the owner's API app).
- A38: checkout gives 5%/max $5 to a new buyer with a friend's code, PayPal breakdown carries discount 5.00 and total 105.00; first-order-only and own-code refused; voucher capped at margin headroom ($20 of $30) and $10 kept; repeat capture does not spend twice; A38 issues $4/$5 vouchers after 30 days, voids refunded, skips early, idempotent. NOT tested with real PayPal sandbox yet.
- Migration lock: a lock held by a connection idle 62 s was terminated and migrations finished in 12 s.

## 15 Dec 2026 — 0.7.3 revenue target, Page token, ad report, self-tick (local, Postgres)
- Worker 106/106, core 49/49, api 37/37, web 17/17, server 6/6.
- New assertions: Facebook /feed is called with the Page token from `?fields=access_token`, not the system-user token; A61 revenue counts approved + pending commission ($20) and ignores reversed commission and GMV; monthly_targets row written; A39 stores clicks 42 and CPC 2.38 from insights; tick lease still lets only one of two concurrent ticks run.
- Live check pending after deploy: self-tick running (agents' last_run_at moving), Facebook post published, A39 draft visible in Admin → Marketing.
- Team signals: A07 writes team_signals (site-search keyword, gap 'air fryer'), queues A30 and raises the gap owner action; A30 shares /guides/best-gifts-for-dad once with its own title and og:image, not again within 30 days. Worker 107/107.
- Live: budget paid_ads_daily_inr set to 150 in Admin (PATCH 200, 11:24 UTC) on the owner's instruction.

## 15 Dec 2026 — 0.7.4 visitor counting, click quality (local)
- server 7/7 (page views: utm/google counted, Googlebot, assets and /api skipped), api 37/37 (supertest click flagged bot; mobile browser click from a BuySense page counted), worker 107/107.

## 15 Dec 2026 — 0.7.5 security hardening (local, PostgreSQL 16 + pgvector)
- apps/api 42/42 (new: account lockout after wrong passwords, 2FA lockout ends session, consent opt-in refused, admin security summary).
- apps/server 9/9 (new: page security headers, probes 404 then source blocked while a shopper is not, 429 flood ceiling, private addresses never limited).
- apps/worker 100 passed, 10 skipped; new security.int.test.ts 3/3 (A55 hourly, burst clicks marked bot, shopper untouched, one owner action, lockout critical). orchestrator.int.test.ts needs Redis (not available here; unchanged code).
- `pnpm audit --prod`: no known vulnerabilities. Git history scanned for API keys, DB URLs, tokens and private keys: none found.

## 17 Dec 2026 — 0.9.0 divisions Phase 1
- packages/core/test/divisions.test.ts: 8 passed (division config, 15 capabilities mapped, gated features never live, quote maths, deadline, currency, budget planner).
- apps/api/test/divisions.int.test.ts against Postgres 16 + pgvector: 5 passed (early access, alternatives, budget plan, quote analysis refusal without AI, RFQ double opt-in + A41 inbox + admin guard).
- apps/web: typecheck, 19 tests, next build OK; pages rendered locally and checked on desktop and mobile.

## 17 Dec 2026 — 0.9.1 procurement Phase A
- Local Postgres 16 + pgvector, Redis 7.
- apps/worker: 22 files, 130 tests passed (new procurement.int.test.ts 3/3: A40 drafts exactly one priced quote with cost and margin and emails nobody; A61 measures 3 experiments and asks the owner when a week ends; procurementReport gives the 10 mandate lines. ai.int.test.ts: A20 saves a prospect only when its site was in the search sources, reruns add 0, owner action says "not partners yet").
- apps/api: 77 passed (new admin procurement test: approve emails the buyer once with the stored total, second approve 400, decline withdraws, prospect "approved" needs evidence, experiments keep/kill).
- packages/core 57 passed; apps/web 19 tests, typecheck and next build OK.
- Not yet proven live: A20 web search with the production key; first real business RFQ.

## 17 Dec 2026 — 0.9.2 supplier portal
- apps/api: 79 passed (new supplier.int.test.ts 2/2: CSV parsing with quoted cells and row errors; register needs terms, creates owner action and moves the prospect to applied; pending suppliers can upload but not see RFQs; verify needs a note and emails the supplier; supplier view hides buyer email/company/budget; one quote per supplier, buyer emailed once; buyer sees only own RFQs, anonymised, best total 1740 vs 1900; proceed is idempotent, emails the supplier "not an order yet", creates an agreement owner action, creates no order; closed RFQ refuses new quotes).
- apps/worker 130 passed (procurement report with supplier lines); apps/web 19 tests, typecheck, next build OK (/supplier, /account/rfqs).

## 17 Dec 2026 — 0.10.0 frontend redesign
- packages/core 67 passed (new listing-text.test.ts 10/10: title cleanup, HTML/logistics stripping, spec extraction, synonym tsquery).
- apps/api 79 passed against Postgres 16 + pgvector (search SQL changed: synonyms, any-word fallback, recommended order). apps/web 19 passed; all typechecks and builds OK.
- scripts/audit-site.mjs against a local staging copy (16 real products copied from the live site, stored is_synthetic=true): 160 passed, 0 failed, 150 pages on desktop and phone. Checkout created an order (HTTP 201) and handed off to a local PayPal test double; no real money and no PayPal account touched.
## 17 Dec 2026 — 0.9.3 API + MCP
- apps/api: 81 passed (new developer.int.test.ts 2/2: key shown once and hashed, max 3, revoke, cross-account revoke 404; search ranking relevance→price, synthetic excluded, offers totals; quote comparison; usage metering; daily and per-minute 429; MCP initialize/version negotiation, notifications 202, tools/list, tools/call results and isError, unknown tool/method errors, create_rfq sends exactly one confirmation and stays inactive, calls/errors metered).
- packages/core 57; apps/web 19 tests, typecheck, next build OK (/developers/keys, /developers/docs).

## 17 Dec 2026 — 0.9.4 supplier outreach
- apps/worker: 135 passed (new outreach.int.test.ts 4/4: email acceptance rules, ramp 25→50→75 capped at 75, honest template with opt-out and postal address, cap per run and per day, off-site email dropped, affiliate programmes and suppressed addresses never emailed, follow-ups at 5 and 12 days then stop, reply stops follow-ups, rejected address suppressed, disabled switch).
- apps/api: 83 passed (opt-out link: bad token 400, valid token suppresses and closes the prospect, one-click POST).

## 17 Dec 2026 — 0.10.1 categorisation
- packages/core 70 passed (new category-rules.test.ts: the 4 live misplacements fixed, correct ones kept, whole-word only, nothing guessed).
- apps/worker new categorisation.int.test.ts 1/1 (4 moved, sensible and unmatched ones kept, new import placed, re-check runs once per version). Full worker suite: 133 passed; 3 failures (suppliers CJ delivery estimate, outreach x2) fail identically on main without this change.

## 24 Dec 2026 — 75 marketing campaigns (migration 0099)
- apps/worker: campaigns.int.test.ts 5/5 (exactly 75 rows, handlers exist, delete refused; tags and aliases; unconfirmed, own-address and synthetic records not counted; READY to ACTIVE only on recorded work; overdue and paused agents reported). Whole suite: 303 passed; orchestrator.int.test.ts first failed because no Redis was running locally, then passed with Redis.
- apps/api: 123 passed (register is staff only, results can't be typed in, at most 8 promoted, sign-up tags stored, unsafe tags dropped). apps/web: 42 passed.
- Not verified live: needs the merge and a deploy.

## 24 Dec 2026 — affiliate programme
- packages/core 129, apps/web 41, apps/worker 301, apps/api 132, apps/server 9: all passed. New: affiliate-programme.test.ts (4), affiliate.int.test.ts (10, PayPal stand-in), A38 commission case (1).
- Affiliate dashboard: affiliate.int.test.ts 10/10 (bot clicks left out, search, details, payout totals), apps/web 41. Browser run on a local copy with test data: Admin → Affiliates and /affiliates/me show the right figures, no sideways scroll at 390 px.
- Real browser against the built site with a local database: sign-up gave a code and links, the WhatsApp order text carried the code, one visit counted, results page opened, no page errors, no sideways scroll at 390 px. A real sale has not been made.

## 24 Dec 2026 — affiliate accounts, panel and Admin payments
- apps/api: affiliate.int.test.ts 15/15, account tests 20/20. apps/web: 44/44. Typecheck clean, next build succeeded.
- Local run with synthetic rows: sign-up, sign-in, panel, Admin list and payments opened at 1280 px and 390 px without page errors or sideways scroll of the page.
- Not tested on the live site yet.

## 24 Dec 2026 — affiliate first steps (S18.1a)
- apps/api: affiliate.int.test.ts 16/16. apps/web: 46/46, typecheck clean, next build succeeded.
- Local browser run with test data: join, copy a caption, refused and accepted post link, own click not counted as a real visitor, another browser counted once, Admin check of the post; no page errors, no sideways scroll at 390 px.

- 30 Dec 2026 (DIV, point 5 combined bounce stop): apps/worker interest-only.int.test.ts 7/7 pass; outreach, buyer-outreach, outreach-holds/safety/volume 65/65 pass; `pnpm -s build` OK.
