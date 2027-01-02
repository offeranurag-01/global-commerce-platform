# Requirements Checklist — Global Autonomous AI Commerce Platform

> Checkpoint 13 Dec 2026 (end of day): see PROJECT_STATUS.md "RESUME POINT". Live-verified: PayPal sandbox, SMTP email, Cuelinks API. Amazon Associates India set up (provisional by owner decision).

Source: owner's 34-section specification (13 Dec 2026). Every numbered section,
every agent (60), every free tool (40), every dashboard section (45) and every
acceptance criterion (30) is listed here so coverage can be traced.

**Status legend**

| Mark | Meaning |
|---|---|
| ☐ | Not started |
| ◐ | Partially built (code exists, not complete or not tested) |
| ☑ | Built and verified by an automated test or a recorded manual check |
| ⏳ | Built as far as possible; **awaiting an external dependency** (owner action, credentials, programme approval, server) — see `OWNER_ACTIONS.md` |
| ⛔ | Deliberately not done (would break a hard rule); reason given |

Each line carries an ID (`S<section>.<n>`) so code, tests and commits can cite it.
Update the mark **only** when the evidence column can point at a test or file.

---

## Hard rules (apply to every section)

| ID | Rule | Enforcement |
|---|---|---|
| HR.1 | No fake agents, simulated integrations, dummy sales, fabricated analytics, non-functional buttons | Agent registry requires a real handler; dashboard reads only DB; UI buttons call real endpoints or are rendered disabled with a "waiting for X" reason |
| HR.2 | Every feature functional or marked "awaiting dependency" | `dependency_status` field on agents, integrations, modules |
| HR.3 | Owner handles payment onboarding, banking, KYC, legal approvals | Owner Action Centre (S22) |
| HR.4 | Never bypass CAPTCHA, OTP, KYC, access controls, programme rules | Registration agent halts and files an owner action instead |
| HR.5 | Never scrape restricted content | Source allowlist + robots/terms flag per source |
| HR.6 | Paid ad budget defaults to ZERO | `PAID_ADVERTISING_ENABLED=false`, budget row = 0, agent 39 refuses spend |
| HR.7 | Never fabricate reviews, scarcity, discounts, stock counters, prices | Product page renders only sourced fields, with timestamp |
| HR.8 | Synthetic data only for dev/load tests, always labelled | `is_synthetic` column on products/offers/orders; production reports exclude it |
| HR.9 | Revenue targets are objectives, not guarantees | Reports show target vs actual, never projections as results |
| HR.10 | No unrestricted financial authority to LLMs | Financial actions only via deterministic code + limits + approvals |
| HR.11 | External content is untrusted (prompt-injection defence) | Content is passed as data, never as instructions; agent permissions are server-side |
| HR.12 | Never claim integration complete until tested | `INTEGRATIONS.md` status column requires test evidence |

---

## S1 — Role and authority

| ID | Requirement | Status |
|---|---|---|
| S1.1 | Act across 15 executive/team roles (CEO…International BD) | ◐ Represented by the 60 logical agents (S19) grouped into departments |
| S1.2 | Build the complete business OS, not just a website (agents, workflows, backend, DB, monitoring, analytics, marketing, infra) | ◐ Phase 1 foundation built (see PROJECT_STATUS.md) |
| S1.3 | Owner keeps payment gateway, banking, financial authorisations | ⏳ Owner Action Centre |
| S1.4 | Automate all other routine operations where authorised | ◐ 36 of 60 agents automate routine operations |
| S1.5 | No fake agents / simulated integrations / dummy sales / fabricated analytics / dead buttons | HR.1 |

## S2 — Primary business objectives

| ID | Requirement | Status |
|---|---|---|
| S2.1 | Customers can: discover, compare products, compare prices, find cheaper alternatives, save money, discover new products | ◐ Search, product pages, comparison, 38 tools, assistant built; awaits real catalogue |
| S2.2 | Purchase physical, digital, SaaS, AI tools, PDFs/ebooks, courses, professional services | ☐ (affiliate redirect or direct checkout per model, S3) |
| S2.3 | Track prices, personalised recommendations, compare sellers worldwide, discounts/offers | ☐ (S18) |
| S2.4 | Catalogue milestones 1k → 5k → 10k → 25k → 50k; architecture for 1M+ | ☑ milestones in business_targets; 50k load test passes |
| S2.5 | Revenue milestones USD 1k / 5k / 10k / 100k+ monthly; operating profit objective USD 2k/month | ☑ stored as targets in business_targets; A60 reports target vs actual |
| S2.6 | Optimise for contribution and operating profit after all expenses | ☐ (S23) |
| S2.7 | Operate 24×7×365 | ☐ (S25, S29: restart policies, durable queues) |

## S3 — Business model

| ID | Requirement | Status |
|---|---|---|
| S3.A | Affiliate: import authorised products, details, multi-merchant compare, tracked redirect; seller handles payment/stock/shipping/support/refunds; we earn approved commission | ☐ |
| S3.B | Dropshipping: import supplier products, profitable price, our checkout, PayPal, auto-forward to supplier, tracking sync, support/returns, merchant-of-record duties | ⏳ needs PayPal + supplier accounts |
| S3.C | Digital products: PDFs, ebooks, templates, spreadsheets, presentations, planners, design assets, business docs, software licences, downloads; auto-delivery | ⏳ needs licensed inventory + payments |
| S3.D | Software affiliate: SaaS, AI, business, hosting, productivity, CRM/ERP, dev tools, cloud, marketing, accounting, design, automation; recurring commissions | ⏳ needs programme approvals |
| S3.E | Print on demand: personalised gifts, custom products, merch, office, original art, posters/canvas, corporate gifts | ⏳ needs POD account (Printful/Printify/etc.) |
| S3.F | Lead generation: qualified enquiries, approved vendors, lead commissions, acceptance & payment tracking | ☐ |
| S3.G | Additional: sponsored placements, featured sellers, display ads, premium membership, business subscriptions, white-label widgets, data/API subscriptions, corporate purchasing | ☐ (placements must be labelled "Sponsored") |
| S3.H | System stores correct business model per offer (`offer.model` enum) | ☐ |
| S3.I | Affiliate → merchant redirect; direct → our checkout; never mixed confusingly (separate CTAs, separate cart) | ☐ |

## S4 — Global product categories

| ID | Requirement | Status |
|---|---|---|
| S4.A | Electronics (19 subcategories) | ☐ seed |
| S4.B | Home and kitchen (12) | ☐ seed |
| S4.C | Fashion and lifestyle (9) | ☐ seed |
| S4.D | Beauty and personal care (5) | ☐ seed |
| S4.E | Sports and fitness (7) | ☐ seed |
| S4.F | Automobile accessories (7) | ☐ seed |
| S4.G | Pet products (6) | ☐ seed |
| S4.H | Office and business (8) | ☐ seed |
| S4.I | Industrial and commercial (10) | ☐ seed |
| S4.J | AI products and services (17) | ☐ seed |
| S4.K | Software and SaaS (19) | ☐ seed |
| S4.L | Digital products (20) | ☐ seed |
| S4.M | Education (10) | ☐ seed |
| S4.N | Travel and experiences (8) | ☐ seed |
| S4.O | Professional services (9) | ☐ seed |
| S4.P | Gifts and personalised (9) | ☐ seed |
| S4.Q | Garden and outdoor (5) | ☐ seed |
| S4.R | Hobbies and creative (6) | ☐ seed |
| S4.1 | Expandable category management (admin CRUD, tree, per-country visibility) | ☐ |
| S4.2 | Auto-add categories after legality/eligibility/quality/rights checks (proposed → approved workflow) | ☐ |
| S4.3 | Exclude prohibited/counterfeit/unsafe/unlicensed/illicit/unsupported regulated products (blocklist + compliance check) | ☐ |
| S4.4 | Never publish pirated PDFs, stolen ebooks, unauthorised licences, unlicensed digital goods (`commercial_rights` required to publish digital) | ☐ |

## S5 — Product catalogue target

| ID | Requirement | Status |
|---|---|---|
| S5.1 | Per-category planning allocation (18 categories) stored as configurable targets | ☑ categories.target_count seeded; core test |
| S5.2 | Recalculate programmatically and adjust to exactly 50,000 (listed figures verified to sum to 50,000; largest-remainder rebalancing for milestones and edits) | ☑ `packages/core/test/core.test.ts` |
| S5.3 | Allocation flexible by commercial availability and demand | ☐ |
| S5.4 | Same product from multiple sellers counts once (canonical product + offers) | ☑ canonical product + offers; re-import test (AC10) |
| S5.5 | Separate counts: unique products, variants, merchant offers, active, out-of-stock, approved affiliate, direct-sale, pending, needs-review | ☑ catalogueCounts in packages/db/src/metrics.ts |
| S5.6 | Quality over numerical targets | ☑ publish threshold 70 (S9.4) |

## S6 — Affiliate network discovery and registration

| ID | Requirement | Status |
|---|---|---|
| S6.1 | Affiliate Partnership Agent: discover, evaluate, apply, manage | ☐ agents 16–19 |
| S6.2 | Research candidates: 24 global networks listed (Amazon Associates … Cuelinks, EarnKaro, others) | ☐ seeded as `research_candidate` · Cuelinks: channel 342266 verified; API v3 links + commission sync built, stub-tested (worker cuelinks.int.test.ts, api self-test); live API verified 13 Dec (TEST_RESULTS) · Awin: API sync of joined advertisers, templates, feeds, transactions built and stub-tested (awin.int.test.ts); live verified 14 Dec (TEST_RESULTS) · Admitad: connected programmes, templates, actions built and stub-tested (admitad.int.test.ts); live verified 14 Dec (TEST_RESULTS) |
| S6.3 | Software & AI programmes (HubSpot … recurring SaaS) | ☐ seeded |
| S6.4 | Digital product programmes (Udemy … individual publishers) | ☐ seeded |
| S6.5 | Travel programmes (booking platforms … regional) | ☐ seeded |
| S6.6 | Treat every name as a candidate; verify existence, eligibility, commission, country support from official sources; assume nothing | ☐ `verified_at` + `source_url` required before status leaves `candidate` |
| S6.7 | 20-step registration workflow (URL → legitimacy → requirements → India eligibility → promo methods → API/feed → commission → duration → attribution window → payout methods → threshold → settlement → tax docs → automation allowed? → prepare → submit where permitted → monitor email → track pending → integrate → import) | ☐ modelled as a state machine with one column per check |
| S6.8 | Never false identities, duplicate accounts, invented traffic, misrepresentation | HR.4 |
| S6.9 | Never bypass CAPTCHA/OTP/KYC/security/rules | HR.4 |
| S6.10 | Owner consent/verification → consolidated owner action; continue independent applications; resume after approval | ☐ |
| S6.11 | Partnership CRM with 21 fields (merchant, URL, category, country, application date, status, approval date, rejection reason, commission, payout method, threshold, traffic channels, API status, feed status, products imported, sales, pending/approved/reversed commissions, amount received, next action) | ◐ Admin → Programmes: status, markets, commission, cookie window, payout threshold, link templates, report imports; full 21-field CRM view pending |

## S7 — Dropshipping supplier agent

| ID | Requirement | Status |
|---|---|---|
| S7.1 | Research 21 supplier candidates (CJdropshipping … direct brands) | ☐ seeded as candidates |
| S7.2 | Verify each supplier before activation | ◐ CJdropshipping, Printful, Printify: API self-test live-verified 14 Dec (sign-in + read; 0 products yet); ordering_verified stays false; 24 Dec: an empty CJ list never marks offers stale (suppliers.int.test.ts) |
| S7.3 | Supplier score from 15 factors (cost, delivery cost, reliability, quality, reviews, replacement, refund, API, inventory accuracy, packaging, coverage, tracking, eligibility, compliance, profit) — configurable weights | ☐ |
| S7.4 | Prefer local fulfilment in customer's country | ☐ |
| S7.5 | Auto-identify backup suppliers | ☐ |
| S7.6 | Direct-sale activation gate: payment configured, ordering verified, delivery cost known, returns established, tax addressed, funding limits set, profitability positive | ☐ (enforced in code as a gate function) |

## S8 — Autonomous product discovery engine

| ID | Requirement | Status |
|---|---|---|
| S8.1 | Daily operation | ☐ |
| S8.2 | Discover new/trending/demand/seasonal products; bestseller feeds; new software; new AI; profitable digital; competitor (permitted); higher-commission merchants; low-return-risk | ☐ |
| S8.3 | Detect discontinued, unavailable, price changes, duplicates, broken links, underperforming categories | ☐ (28 Dec: feed rows with a price-only or unreadable title are refused and come off sale; tests in core.test.ts and discovery.int.test.ts) |
| S8.4 | Authorised sources only: official APIs, merchant/network feeds, supplier APIs, sitemaps where permitted, licensed DBs, CSV/XML, partner catalogues, permitted public research | ☐ importer framework with CSV/XML/JSON-feed adapters |
| S8.5 | Never scrape restricted content / bypass auth / contracts | HR.5 |
| S8.6 | Capacity: research ≤5,000/day, validate ≤1,000/day, publish 500–1,000/day (configurable caps) | ☐ |
| S8.7 | Refresh by freshness, merchant requirements, API quotas | ☐ |
| S8.8 | Continue discovery after 50k | ☐ |

## S9 — Product quality scoring

| ID | Requirement | Status |
|---|---|---|
| S9.1 | Opportunity score /100 with default weights 20/20/15/10/10/10/5/5/5 | ☑ scoring.ts + core tests |
| S9.2 | Weights configurable | ☑ weights passed per call; profile table |
| S9.3 | Separate profiles: affiliate, software, digital, physical | ☑ 4 profiles each sum to 100 (test) |
| S9.4 | Publish threshold 70 (configurable); below stays in research | ☑ business_targets.publish_threshold |
| S9.5 | Legal/licence/safety checks override scores | ☑ compliance override test; 25 Dec: live titles re-screened when the keyword list changes (`growth-marketing.int.test.ts`) |
| S9.6 | Commission is not primary criterion for customer rankings; rankings = relevance, quality, value, availability, preference | ☑ customerRank has no commission input (test) |

## S10 — Pricing and margin management

| ID | Requirement | Status |
|---|---|---|
| S10.1 | Affiliate: merchant-authorised price, never altered; record % or flat commission; expected approved earnings incl. reversal rate; multi-seller offers; price freshness shown; current price via authorised methods | ☐ |
| S10.2 | Dropship cost components (12): supplier cost, shipping, packaging, payment processing, FX, duties/taxes, return provision, replacement provision, marketing allowance, support allowance, expected contribution, risk reserve | ☐ |
| S10.3 | Default target margins by category (electronics 12–18 … industrial 10–25) configurable | ☑ DEFAULT_TARGET_MARGINS (move to DB in phase 2) |
| S10.4 | Formula: price = fixed / (1 − variable rate − target margin); example 20/(1−0.10−0.25) = 30.77 must reproduce exactly | ☑ unit test reproduces 30.77 |
| S10.5 | Acquisition cost included without double-counting % and fixed | ☑ core test |
| S10.6 | Margin ≠ markup (helpers named and tested separately) | ☑ separate helpers + tests |
| S10.7 | Compare with competing offers; if not profitable+competitive → find other supplier / reduce costs / affiliate alternative / suspend; never below min contribution without authorised exception | ☑ decideDirectSale + tests |
| S10.8 | Auto-reprice on supplier cost, FX, delivery changes | ◐ A15 reprices on cost change; FX source not connected |

## S11 — Website design and UX

| ID | Requirement | Status |
|---|---|---|
| S11.1 | Modern, professional, fast, interactive, mobile-first, accessible, trustworthy, clean, all ages, original branding, responsive | ◐ Responsive, branded; screenshots desktop+mobile; full a11y audit pending |
| S11.2 | Marketplace + comparison engine + AI assistant | ◐ comparison + assistant (deterministic) |
| S11.3 | No copying protected branding/layouts/content | ☑ original BuySense brand |
| S11.4 | Homepage (22 items): logo, universal search, country, currency, language selectors, categories, AI assistant, trending, today's deals, price drops, new arrivals, popular AI tools, software recs, digital downloads, physical collections, free tools, personalised, recently viewed, verified merchant info, affiliate disclosure, account, wishlist, cart (direct only) | ◐ most homepage items built; trending/deals empty until real catalogue |
| S11.5 | Product page (29 items): authorised images, title, brand, key specs, current price, currency, seller, price timestamp, delivery, description, benefits, limitations, compatibility, alternatives, similar, comparison table, price history (authorised), offers, verified source, return/warranty, reviews (authorised), AI review summary (permitted), merchant rating, save, price alert, share, buy from seller, add to cart (direct), affiliate disclosure | ◐ product page with offers, price timestamp, history, alerts, JSON-LD |
| S11.6 | No fake reviews, false scarcity, fabricated discounts, misleading stock counters | HR.7 |

## S12 — AI shopping assistant

| ID | Requirement | Status |
|---|---|---|
| S12.1 | Natural-language understanding of the 8 example queries | ☐ |
| S12.2 | Understand budget, country, preferences | ☐ |
| S12.3 | Search actual DB (retrieval: Postgres FTS + pgvector) | ☐ |
| S12.4 | Compare verified specs; ask clarifying questions; explain; show live offers; cheaper alternatives; recurring charges; total cost of ownership; purchase links; limitations | ☐ |
| S12.5 | Never invent prices/products/reviews/availability/offers (answers cite product IDs; post-check rejects unknown IDs/prices) | ☐ |
| S12.7 | Free AI purchasing assistant for every business (owner 25 Dec 2026): own words to a checked request, asks for missing details, never prices, orders or promises | ◐ live since 26 Dec 2026 (PR 187), one live AI reading right; 27 Dec visitor fix live (PR 195); services live 29 Dec (PR 205); shorter request form merged 30 Dec (PR 207); phone link and clearer confirm step live 31 Dec (PR 218); 1 Jan wording "quotes reach you through BuySense" built, not live yet |
| S12.8 | Reasons to return (owner 31 Dec 2026): open requirements page, visiting card, QR code, catalogue, badge, sourcing widget, share buttons, quotation requests by consent, supplier offers, tender alerts by email, partner results page; later country pages, creator storefronts | ◐ built and tested up to the partner page (`requirements.int.test.ts`, `tender-alerts.int.test.ts`, `listings.int.test.ts`, `company-share.test.ts`), not live until merged; the rest ☐ |
| S12.6 | Works without an LLM key in degraded deterministic mode; full mode ⏳ needs model API key | ⏳ |

## S13 — Free customer acquisition tools (40)

Each tool must be functional, create genuine value, and recommend real catalogue products where relevant, not commission-driven.

| # | Tool | Type | Status |
|---|---|---|---|
| T1 | AI product comparison | catalogue + AI | ☑ /compare: up to 4 products, spec union (missing = "not listed", never guessed), best current offer |
| T2 | Lowest available price finder | catalogue | ◐ built; uses catalogue (empty until imports) |
| T3 | Price history checker | catalogue (authorised history) | ◐ built; 0.11.0 adds the deterministic buy-now-or-wait verdict (`packages/core/test/buy-timing.test.ts`, API `developer.int.test.ts`) |
| T4 | Price-drop alert | catalogue + notifications | ◐ built; uses catalogue (empty until imports) |
| T5 | AI laptop selector | wizard + catalogue | ☑ use/budget wizard → spec advice + laptops from catalogue |
| T6 | Smartphone comparison | catalogue | ◐ built; uses catalogue (empty until imports) |
| T7 | Desktop PC builder | compatibility rules + catalogue | ☑ socket, RAM type, form factor, GPU length, PSU headroom checks |
| T8 | Gaming PC budget calculator | calculator | ☑ live calculator |
| T9 | Software recommendation engine | wizard + catalogue | ☑ yearly cost (monthly vs annual) + software-saas catalogue |
| T10 | Website hosting cost calculator | calculator | ☑ live calculator |
| T11 | AI subscription comparison | catalogue | ◐ built; uses catalogue (empty until imports) |
| T12 | Authorised review summariser | AI over authorised reviews | ⏳ awaiting a licensed review source (shown without link, reason displayed) |
| T13 | Cheaper alternative finder | catalogue | ◐ built; uses catalogue (empty until imports) |
| T14 | Gift recommendation engine | wizard + catalogue | ◐ built; uses catalogue (empty until imports) |
| T15 | AI shopping assistant | S12 | ◐ built; uses catalogue (empty until imports) |
| T16 | Coupon discovery | network coupon feeds | ⏳ awaiting approved affiliate networks with voucher feeds |
| T17 | Product compatibility checker | rules + specs | ☑ charger (W/USB-PD) and RAM upgrade checks |
| T18 | Subscription cost optimiser | calculator | ☑ live calculator |
| T19 | Home office setup planner | wizard + catalogue | ☑ live calculator |
| T20 | Travel packing list generator | rules | ☑ live calculator |
| T21 | Appliance running cost calculator | calculator | ☑ live calculator |
| T22 | Air conditioner capacity estimator | calculator | ☑ live calculator |
| T23 | Television size calculator | calculator | ☑ live calculator |
| T24 | Camera lens compatibility checker | mount rules | ☑ live calculator |
| T25 | Business software cost calculator | calculator | ☑ live calculator |
| T26 | Currency conversion calculator | FX rates | ☑ live calculator |
| T27 | Total ownership cost calculator | calculator | ☑ live calculator |
| T28 | Product value score calculator | calculator | ☑ live calculator |
| T29 | PDF and template discovery | catalogue | ◐ built; uses catalogue (empty until imports) |
| T30 | Business automation savings calculator | calculator | ☑ live calculator |
| T31 | Software stack cost calculator | calculator | ☑ live calculator |
| T32 | Website development cost calculator | calculator | ☑ live calculator |
| T33 | Laptop upgrade recommendation | wizard | ☑ upgrade vs replace verdict with reasons |
| T34 | Computer component price comparison | catalogue | ◐ built; uses catalogue (empty until imports) |
| T35 | Business equipment budget planner | planner | ☑ live calculator |
| T36 | Travel equipment budget calculator | calculator | ☑ live calculator |
| T37 | Online course comparison | catalogue | ◐ built; uses catalogue (empty until imports) |
| T38 | Subscription renewal reminder | account + notifications | ☑ downloadable calendar (.ics) reminders with alarms, no account needed; email reminders follow when SMTP is configured |
| T39 | Shopping budget planner | planner | ☑ live calculator |
| T40 | AI tool selection wizard | wizard + catalogue | ◐ built; uses catalogue (empty until imports) |

## S14 — International market support

| ID | Requirement | Status |
|---|---|---|
| S14.1 | 24 initial markets: US, UK, CA, AU, IN, DE, FR, IT, ES, NL, NZ, SG, AE, SA, JP, ZA, IE, SE, CH, BR, MX, MY, ID, PH | ☐ seed |
| S14.2 | Add countries without redevelopment (data-driven `countries` table) | ☐ |
| S14.3 | Country catalogues, local currencies, languages, regional affiliate IDs, merchant eligibility, regional pricing, taxes, delivery availability, shipping restrictions, local standards, country offers | ☐ |
| S14.4 | International SEO, hreflang, localised URLs (`/{country}-{lang}/…`), user-controlled country selection | ☐ |
| S14.5 | Affiliate discovery global where eligible; direct sales enabled per country only after verification | ☐ `country.direct_sales_enabled` gate |

## S15 — PayPal payment integration

| ID | Requirement | Status |
|---|---|---|
| S15.1 | PayPal checkout + supported card options | ⏳ sandbox credentials |
| S15.2 | Server-side order creation, capture, verification | ☐ |
| S15.3 | Currency support | ☐ |
| S15.4 | Webhook signature verification | ☐ |
| S15.5 | Duplicate payment protection (idempotency keys) | ☐ |
| S15.6 | Order confirmation, refund workflow, reconciliation, payment logs, disputes | ☐ |
| S15.7 | Secure digital delivery after verified capture | ☐ |
| S15.8 | Failed payment recovery | ☐ |
| S15.9 | Sandbox testing; live mode config behind `PAYPAL_LIVE_ENABLED` | ⏳ |
| S15.10 | Never mark paid from client success page | ☐ |
| S15.11 | No card storage; credentials never in frontend/source/logs/prompts | ☐ |
| S15.12 | Confirm PayPal country/transaction requirements from official docs before production | ⏳ owner + research |
| S15.13 | Affiliate stays on merchant checkout; configurable payout methods for networks | ☐ |

## S16 — SEO department

| ID | Requirement | Status |
|---|---|---|
| S16.1 | 19 responsibilities (technical, on-page, keywords, product, category, international, strategy, internal linking, opportunity, competitor, Search Console, indexing, broken links, freshness, duplicate content, structured data, sitemaps, images, CWV, crawl efficiency) | ☐ agents 23–29 |
| S16.2 | Unique URLs, canonicals, Product + Offer structured data, breadcrumbs, Organisation, Article, accurate availability | ◐ canonicals on all public pages; Product+Offer, BreadcrumbList, Organization, WebSite, Article+FAQPage (guides), WebApplication (tools); test `apps/web/test/seo.test.ts` (14 Dec) |
| S16.3 | Automated sitemaps + sitemap index, robots.txt, pagination, controlled filter indexing | ☐ |
| S16.4 | Regional SEO, localisation, dynamic metadata, optimised images, SSR | ☐ |
| S16.5 | Do not index thin/duplicate/unavailable/low-value pages (`indexable` computed flag) | ◐ 25 Dec: duplicate guides archived and redirected (0109), one title per own-product page; `content.int.test.ts`, `directory.int.test.ts` |
| S16.6 | Original content types: comparisons, alternatives, cost calcs, buying guides, compatibility, analyses, data insights, FAQs, differences | ◐ 6 evidence-based buying guides at /guides with FAQs, linked to the live calculators (14 Dec) |
| S16.7 | Never claim hands-on testing; no spam, doorways, fake reviews, artificial backlinks, copied descriptions | ☐ content verification agent 26 |
| S16.8 | Monthly objectives: 30 comparisons, 20 guides, 20 alternatives, 10 analyses, 10 educational, 3+ tools; adjust by quality | ☐ configurable |
| S16.9 | Search Console monitoring | ⏳ needs owner-verified domain; `GOOGLE_SITE_VERIFICATION` / `BING_SITE_VERIFICATION` env tags and IndexNow key + `scripts/indexnow.mjs` ready (14 Dec) |

## S17 — Marketing department

| ID | Requirement | Status |
|---|---|---|
| S17.1 | Agents for Facebook, Instagram, YouTube, Pinterest, LinkedIn, X, short-video, email, web push, community, creators, referrals, content, search | ◐ A30 drafts, A33 FB/IG, A34 Pinterest, A36 email, A39 Meta ads built and tested with stand-ins (0.7.0); live needs owner tokens (OWNER_ACTIONS 6a). YouTube, LinkedIn, X, video not yet |
| S17.2 | Authorised business accounts + official APIs only | ⏳ per-platform accounts; WhatsApp through Meta's Cloud API built, off, tested with a stand-in only (`apps/api/test/whatsapp.int.test.ts`, 29 Dec) |
| S17.3 | 13 content types (demos, comparisons, educational videos, tips, alternatives, AI comparisons, digital demos, daily deals, weekly recs, benefit stories, infographics, guides) | ☐ |
| S17.4 | Daily caps: Shorts 2, Reels 2, FB 2, Pins 5, LinkedIn 1, X 2 (max, adjustable) | ◐ one cap per platform, SOCIAL_DAILY_POST_CAP (default 6 on Facebook and Instagram since the owner's 24 Dec request for two reels a day, 10 on Pinterest) |
| S17.5 | Original content, authorised assets, clear affiliate disclosure | ✓ posts built from catalogue data; affiliate posts carry the disclosure (tested) |
| S17.6 | No fake accounts, bought followers, artificial engagement, mass messaging, prohibited automation | ✓ official APIs only, owner approval per post |
| S17.7 | Consent where required; auto-honour unsubscribes | ✓ double opt-in newsletter, one-click unsubscribe, List-Unsubscribe header (tested); purchasing opportunity newsletter on its own list and consent (opportunities.int.test.ts; not live yet) |
| S17.8 | Paid ads budget = 0 until owner configures | ✓ owner set Rs 100/day (14 Dec); A39 enforces it hourly, needs PAID_ADVERTISING_ENABLED and approval per ad (tested) |

## S18 — Customer retention engine

| ID | Requirement | Status |
|---|---|---|
| S18.1 | Accounts, guest browsing, wishlists, saved comparisons, price alerts, back-in-stock, new product alerts, personalised recs, weekly summaries, renewal reminders, favourite brands/categories, deal notifications, referrals, premium features, history, preference management | ◐ guest browsing, price-drop and back-in-stock alerts (double opt-in email, one-click stop; SMTP + SPF/DKIM/DMARC verified live 13 Dec), renewal reminders (.ics); **buyer accounts (17 Dec): sign-up with profile, password + email-code login, forgot password, dashboard with orders, addresses, alerts, vouchers, account deletion (apps/api/test/account.int.test.ts, 19 tests)**; wishlists, weekly summaries pending |
| S18.1a | Own affiliate programme (owner 24 Dec 2026): links to items we sell; rates shown only to people who joined (owner, same day), never on public pages; owner-approved payouts | ◐ built and tested (24 Dec: also sign-up/sign-in as affiliate, own panel, Admin payments list; affiliate.int.test.ts 15/15, account tests 20/20) (affiliate.int.test.ts); panel and Admin track first link, post, real visitor and sale separately, affiliate.int.test.ts 16/16 and a local browser run; 31 Dec: 20 more plant and gift items listed (39), prices +20%, built and tested, not live; no real sale yet |
| S18.2 | Free membership programme; earn features via genuine referrals | ☐ |
| S18.3 | No incentivising affiliate clicks/purchases against merchant rules | ☐ |
| S18.4 | Browser extension architecture: user-initiated compare, alternatives, alerts, history, eligible coupons, wishlist sync | ☐ |
| S18.5 | Extension never replaces attribution or injects hidden tracking | ☐ |

## S19 — The 60 AI agents (+ A61 Growth, added by the owner 14 Dec 2026; + A62 Product Finder, 17 Dec 2026)

Each agent must have: unique ID, purpose, task queue, permissions, approved tools, schedule, error handling, metrics, cost limit, activity logs, retry policy, health status, escalation, pause/resume, persistent state. (Implemented as rows in `agent_definitions` + a typed handler; see `AGENT_REGISTRY.md`.)

| # | Agent | Dept | Needs external dependency? | Status |
|---|---|---|---|---|
| 01 | CEO | Executive | — | ☑ handler + tests |
| 02 | COO | Executive | — | ☑ handler + tests |
| 03 | CFO | Executive | — | ☑ handler + tests |
| 04 | CTO | Executive | — | ☑ handler + tests |
| 05 | CMO | Executive | — | ☑ weekly priorities from measured data (unmet searches, markets without offers, better programmes, traffic level); paid ads stay at 0; test |
| 06 | Product Discovery | Product research | authorised feeds | ☑ handler + tests |
| 07 | Trend Research | Product research | data source | ◐ rising and unmet searches from on-site search (test); external trend sources ⏳ none connected |
| 08 | Competitor Research | Product research | permitted data | ☐ registered, disabled (handler not implemented) |
| 09 | Product Validation | Product research | — | ☑ handler + tests |
| 10 | Product Categorisation | Product research | — (LLM optional) | ☑ handler + tests |
| 11 | Duplicate Detection | Product research | — | ☑ handler + tests |
| 12 | Product Listing | Product research | — (LLM optional) | ☑ SEO title (≤60) and description (≤155) from stored data only, refreshed when the product changes, gaps reported; used by product pages; test |
| 13 | Product Image Management | Product research | object storage | ☐ registered, disabled (handler not implemented) |
| 14 | Inventory Monitoring | Product research | feeds | ☑ handler + tests |
| 15 | Dynamic Pricing | Product research | — | ☑ handler + tests |
| 16 | Affiliate Discovery | Partnership | web research | ☐ registered, disabled (handler not implemented) |
| 17 | Affiliate Registration | Partnership | owner identity, programme rules | ⏳ |
| 18 | Affiliate Approval Monitor | Partnership | business email access | ⏳ |
| 19 | Affiliate Link Management | Partnership | approved programmes | ☑ builds links from owner templates (publisher id from AFF_* env only), removes off-host links, suspends/restores offers with programme status; test |
| 20 | Supplier Discovery | Partnership | — | ☐ registered, disabled (handler not implemented) |
| 21 | Supplier Performance | Partnership | supplier accounts | ⏳ |
| 22 | Commission Optimisation | Partnership | — | ☑ EPC, reversal rate per programme; higher-rate unapplied programmes per category; advisory only, never changes rankings; test |
| 23 | Technical SEO | SEO | — | ☑ handler + tests |
| 24 | Keyword Research | SEO | keyword data source | ⏳ |
| 25 | Content Writing | SEO | LLM key | ⏳ |
| 26 | Content Verification | SEO | — | ☑ drafts approved/rejected on length, prohibited claims, affiliate disclosure, hard-coded prices, dead product references; published pages rechecked weekly; test |
| 27 | Internal Linking | SEO | — | ☑ up to 6 related products per live product (same brand, nearest price, cheaper alternatives); shown on product pages; stale links removed; test |
| 28 | Search Performance | SEO | Search Console | ⏳ |
| 29 | International SEO | SEO | — | ◐ market coverage and demand-without-offers report (test); hreflang deliberately not published until translated pages exist |
| 30 | Social Media Manager | Marketing | platform accounts | ⏳ |
| 31 | Short Video Production | Marketing | video tooling | ⏳ |
| 32 | YouTube Management | Marketing | YouTube API | ⏳ |
| 33 | Instagram & Facebook | Marketing | Meta API | ⏳ |
| 34 | Pinterest Marketing | Marketing | Pinterest API | ⏳ |
| 35 | LinkedIn Marketing | Marketing | LinkedIn API | ⏳ |
| 36 | Email Marketing | Marketing | email provider | ⏳ |
| 37 | Partnership Marketing | Marketing | — | ☐ registered, disabled (handler not implemented) |
| 38 | Referral Management | Marketing | — | ☐ registered, disabled (handler not implemented) |
| 39 | Advertising Management | Marketing | owner budget (default 0) | ⏳ |
| 40 | AI Shopping Assistant | Customer ops | LLM key (degraded mode without) | ☑ answers from catalogue only, store-by-store price comparison (/assistant/compare), hourly "find it for me" requests: double opt-in, real matches under budget, max 1 email/day, 30 days, never buys (shopping-agents + api tests) |
| 41 | Customer Support | Customer ops | — | ◐ contact form → triage by category, replies drafted only from policy, owner reminded daily (privacy = urgent); Admin → Support inbox; sending needs SMTP ⏳; test |
| 42 | Order Management | Customer ops | PayPal | ⏳ |
| 43 | Shipping Management | Customer ops | supplier tracking | ⏳ |
| 44 | Return Management | Customer ops | — | ☐ registered, disabled (handler not implemented) |
| 45 | Customer Retention | Customer ops | email provider | ☑ handler + tests |
| 46 | Customer Feedback | Customer ops | — | ☑ enquiry categories month on month, return reasons, replies older than 48 h, rising-issue warnings; test |
| 47 | Commission Tracking | Finance | network APIs | ☑ CSV report import (Awin/Impact/CJ-style columns), paid never regresses, stuck-pending and overdue-report owner actions, reversal-rate warning; network APIs ⏳ need approvals |
| 48 | Payment Reconciliation | Finance | PayPal | ☑ every paid order must match a verified capture of the same amount (critical owner action if not); unprocessed and unverified webhook counts; abandoned checkouts; 30-day totals; test |
| 49 | Profitability Analysis | Finance | — | ☑ handler + tests |
| 50 | Business Intelligence | Finance | — | ☑ weekly: zero-result and top searches, clicks by category, visitors by country, tool use, thinnest categories; test |
| 51 | Conversion Optimisation | Finance | traffic | ◐ 28-day funnel by source and click-through measured; experiments held until 2,000 sessions/28 days; test |
| 52 | Website Health Monitor | Tech & governance | — | ☑ handler + tests |
| 53 | Database Management | Tech & governance | — | ☑ handler + tests |
| 54 | Backup Management | Tech & governance | off-site storage | ☑ handler + tests |
| 55 | Defensive Security | Tech & governance | — | ☑ handler + tests |
| 56 | Compliance Monitor | Tech & governance | — | ☑ handler + tests |
| 57 | Cost Control | Tech & governance | — | ☑ handler + tests |
| 58 | Data Quality | Tech & governance | — | ☑ handler + tests |
| 59 | Automation Supervisor | Tech & governance | — | ☑ handler + tests |
| 60 | Owner Reporting | Tech & governance | notification channel | ☑ handler + tests |
| 62 | Product Finder (owner 17 Dec 2026) | Product research | CJ_API_KEY | ☑ unmatched searches + requests → CJ US-warehouse search → max 2 relevant items per keyword to My Products (20/day) → A06 import through normal gates; gives up after 3 tries; tests with stubbed CJ |
| S19.x | Shared orchestration, deterministic code first, selective AI calls; never 60 always-on LLMs | — | ☐ |

## S20 — Agent execution schedule

| ID | Cadence | Jobs | Status |
|---|---|---|---|
| S20.1 | Continuous / event | payment verification, order processing, enquiries, assistant, critical errors, supplier order events | ☐ |
| S20.2 | 5–15 min | worker health, failed-job recovery, critical services, pending orders | ☐ |
| S20.3 | Hourly | priority offer updates, broken integrations, merchant status, expenses, delivery issues | ☐ |
| S20.4 | 6-hourly | opportunity research, price refresh, supplier reliability, affiliate link health, new software | ☐ |
| S20.5 | Daily | discovery, validation/publishing, affiliate research, supplier research, SEO audit, content, social, commission sync, profitability, DB backup, owner report | ☐ |
| S20.6 | Weekly | competitors, category performance, pruning, diversification, marketing strategy, infra review, compliance, backup restore test | ☐ |
| S20.7 | Monthly | business review, P&L, merchant review, cost optimisation, expansion analysis, category review, strategy | ☐ |
| S20.8 | Schedules stored in DB, editable by admin without code | ☑ agent_definitions.schedule, editable via PATCH /admin/agents/:code |
| S20.9 | Respect rate limits, terms, budgets | ◐ budget pause + daily caps; per-source rate limits with importers |

## S21 — Admin dashboard (45 sections)

| # | Section | Status | # | Section | Status |
|---|---|---|---|---|---|
| D1 | Executive overview | ☑ | D24 | Social media | ☐ |
| D2 | Revenue | ◐ | D25 | Marketing campaigns | ☐ |
| D3 | Net operating profit | ◐ | D26 | Customer retention | ☐ |
| D4 | Affiliate commissions | ◐ | D27 | Email subscribers | ☐ |
| D5 | Dropshipping sales | ☐ | D28 | Advertising expenditure | ☐ |
| D6 | Digital product sales | ☐ | D29 | AI agent management | ☑ |
| D7 | Product management | ☐ | D30 | Agent activity logs | ☑ |
| D8 | Product import history | ☐ | D31 | Failed tasks | ☑ |
| D9 | Categories | ◐ | D32 | Server health | ◐ |
| D10 | Supplier management | ◐ | D33 | Database health | ☐ |
| D11 | Affiliate registrations | ◐ | D34 | API usage | ☐ |
| D12 | Merchant approvals | ☐ | D35 | AI expenditure | ◐ |
| D13 | Product pricing | ☐ | D36 | Payment configuration | ☐ |
| D14 | Margin control | ☐ | D37 | Country management | ◐ |
| D15 | Direct orders | ☐ | D38 | Currency management | ◐ |
| D16 | Shipping | ☐ | D39 | Language management | ◐ |
| D17 | Returns | ☐ | D40 | Compliance management | ☐ |
| D18 | Customer enquiries | ☐ | D41 | Owner action centre | ☑ |
| D19 | Website visitors | ☐ | D42 | Business reports | ☑ |
| D20 | Traffic sources | ☐ | D43 | Backup management | ◐ |
| D21 | Conversion rates | ☐ | D44 | User roles and permissions | ☐ |
| D22 | SEO performance | ☐ | D45 | System settings | ☑ |
| D23 | Search rankings | ☐ | | | |

| ID | Requirement | Status |
|---|---|---|
| S21.1 | 26 real-time metrics (unique products, active offers, new today, pending approvals, networks, merchants, daily/monthly visitors, affiliate clicks, affiliate conversion, pending/approved/received commissions, gross direct sales, actual opex, contribution, operating profit, refunds, reversals, profit/visitor, EPC, top products, top countries, agent uptime, automation success, outstanding owner actions) — all from DB | ◐ /admin/overview from DB (finance, catalogue, traffic, agents, owner actions); some metrics need commissions data |
| S21.2 | All 60 agents with states: running, scheduled, idle, waiting for dependency, failed, paused, disabled | ☑ 7 states; worker test |
| S21.3 | Controls: run now, pause, resume, view logs, edit schedule, edit permissions, edit budget, retry failed task | ☑ API test + AdminApp UI |
| S21.4 | Global emergency pause switch | ☑ emergency pause test |

## S22 — Owner action centre

| ID | Requirement | Status |
|---|---|---|
| S22.1 | Single queue for KYC, OTP, agreements, identity, payment activation, bank, external authorisations, out-of-limit financial actions, exceptional disputes, legal approvals, unresolved risks | ☑ owner_actions table + Owner actions tab |
| S22.2 | Each action: required action, reason, service, official link, info needed, commercial consequence, recommended response, auto-continuation workflow | ☑ fields + continuation test |
| S22.3 | Independent work continues while pending | ☑ agents keep running while actions pending |
| S22.4 | One consolidated daily notification for non-urgent | ◐ included in A60 daily report |
| S22.5 | Immediate notification for financial/security/critical incidents | ⏳ needs notification channel |
| S22.6 | Don't interrupt owner for routine tasks | ☑ only dependency/failure escalations file actions |

## S23 — Financial management

| ID | Requirement | Status |
|---|---|---|
| S23.1 | 19 separate ledgers/categories (commission pending/approved/reversed/received, direct revenue, digital revenue, supplier, shipping, gateway, FX, refunds, chargebacks, marketing, hosting, API, software subs, opex, tax provisions, net operating profit) | ☐ |
| S23.2 | Affiliate GMV is never our revenue | ☑ financeSummary excludes GMV (test) |
| S23.3 | Pending commission is never confirmed cash | ☑ pending separated (test) |
| S23.4 | 13 metrics: EPC, revenue/visitor, approved contribution/visitor, CAC, ROAS, CLV, contribution margin, operating margin, product/merchant/country profitability, cash flow, break-even | ☐ |
| S23.5 | Configurable FX rates from approved current sources | ☐ |

## S24 — Cost control

| ID | Requirement | Status |
|---|---|---|
| S24.1 | Implementation budget INR 75,000 (configurable) | ☑ budgets table |
| S24.2 | Monthly tech budget ≤ INR 10,000 (configurable) | ◐ stored; A57 checks AI spend; infra cost entry manual |
| S24.3 | Open source, self-hosted, caching, batching, efficient queries, cheap models for routine, capable for complex, deterministic calculations, dedupe before AI, incremental updates, shared workers | ☐ |
| S24.4 | No unnecessary AI calls; never send whole catalogue to LLM | ☑ no LLM calls in implemented agents |
| S24.5 | No auto-subscription to paid services without spending authorisation | ☑ no paid service is subscribed by code |
| S24.6 | Pause non-essential processing at budget limit; keep critical ops running | ☑ A57 budget pause test |

## S25 — Technical architecture

| ID | Requirement | Status |
|---|---|---|
| S25.1 | Frontend Next.js + TypeScript + Tailwind + accessible components | ☑ apps/web |
| S25.2 | Backend NestJS; Python FastAPI only where justified | ☑ apps/api (NestJS 11) |
| S25.3 | PostgreSQL + pgvector | ☑ |
| S25.4 | Redis + BullMQ | ☑ |
| S25.5 | Postgres FTS first; Meilisearch/Typesense later | ☑ FTS + trigram; 50k search <500 ms |
| S25.6 | Typed workflow engine, model provider abstraction, persistent agent state, n8n for suitable integrations, scheduled + event-driven jobs | ◐ orchestrator + persistent state; LLM abstraction next |
| S25.7 | S3-compatible storage, private bucket for downloads, CDN for public assets | ☐ |
| S25.8 | Hostinger VPS compatible, Docker, Compose, reverse proxy, TLS, automated backups, separate prod/staging | ◐ Docker Compose + Caddy TLS + backups built; not yet deployed |
| S25.9 | Analytics: GA (consent), Search Console, first-party analytics, affiliate analytics | ☐ |
| S25.10 | Monitoring: app logs, worker logs, error monitoring, health endpoints, resource monitoring, incident notifications | ◐ /health, A52 health checks; notifications need webhook |
| S25.11 | PWA first; API ready for Android/iOS | ☐ |
| S25.12 | No unnecessary microservices (modular monolith) | ☑ modular monolith |

## S26 — Database and data management

| ID | Requirement | Status |
|---|---|---|
| S26.1 | Entities (50): users, roles, permissions, products, variants, brands, categories, specs, merchants, suppliers, affiliate programmes, applications, tracking links, offers, price history, inventory, countries, currencies, FX rates, taxes, orders, order items, payment events, supplier orders, tracking, refunds, returns, commissions, digital licences, download permissions, wishlists, price alerts, search history, preferences, marketing consent, articles, SEO metadata, campaigns, social posts, analytics events, agent definitions, agent runs, agent tasks, scheduled jobs, agent costs, approvals, credential references, audit logs, business expenses, financial reports | ☑ 0001_foundation.sql |
| S26.2 | Indexes, relationships, migrations, constraints, UUIDs | ☑ |
| S26.3 | Provenance on every imported record: source merchant, source product ID, source URL, import date, last verified, freshness, location eligibility, commercial rights, attribution, permitted usage | ☑ offers provenance columns |

## S27 — Security and reliability

| ID | Requirement | Status |
|---|---|---|
| S27.1 | Secure auth, admin MFA (TOTP), RBAC, least-privilege agents | ☑ TOTP MFA mandatory for admins (API test); agent permissions narrow-only |
| S27.2 | Credential management (refs only in DB, secrets in env/secret store), encryption of sensitive fields | ☑ AES-256-GCM, secrets only in env |
| S27.3 | Input validation, secure uploads, rate limiting, session management | ◐ zod validation, throttler, hashed sessions; 15 Dec: login/2FA lockouts, form + mail ceilings, site shield (probe blocking, 300/min/IP), all tested (api/server tests); uploads not built |
| S27.4 | Secure webhooks, audit logging, dependency updates, backups, recovery, privacy controls, data deletion | ◐ audit_logs, security_events (hashed IPs, 90-day retention), A55 hourly threat watch (worker test), Dependabot + weekly pnpm audit, backups + restore test; webhooks pending PayPal |
| S27.5 | External content untrusted; cannot change permissions/reveal secrets/authorise payments | HR.11 |
| S27.6 | Research agents separated from financial execution | ☑ financial agents flagged; no LLM in money paths |
| S27.7 | Integration allowlists | ☑ affiliate link host allowlist |
| S27.8 | Idempotency for orders and supplier payments | ◐ idempotency keys in schema; order flow pending |
| S27.9 | Retry limits + dead-letter queues | ☑ retry limits + escalation test |
| S27.10 | No unrestricted financial authority for LLMs | HR.10 |

## S28 — Business compliance

| ID | Requirement | Status |
|---|---|---|
| S28.1 | Research: affiliate disclosures, programme agreements, Indian business reqs, trade, consumer protection, GST/international tax, privacy, cookies, email marketing, digital licensing, copyright, product safety, shipping, returns, payment provider rules | ☐ research notes (not legal advice; owner should have a professional review) |
| S28.2 | Pages (14): About, Contact, Privacy, Terms, Affiliate Disclosure, Advertising Disclosure, Cookie, Shipping, Return & Refund, Digital Download, IP Policy, Seller Information, Editorial & Ranking Methodology, Responsible AI | ☐ drafts; ⏳ legal entity details from owner |
| S28.3 | Distinguish affiliate vs direct responsibilities | ☐ |
| S28.4 | Do not activate unsupported commercial activities until requirements met | ☐ module gates |

## S29 — Launch and automatic activation

| ID | Requirement | Status |
|---|---|---|
| S29.1 | 20-step launch sequence (env check → DB → migrations → integrations → workers → orchestrator → schedules → activate agents → discovery → sync → affiliate discovery → supplier research → SEO monitoring → sitemaps → content planning → marketing → health monitoring → financial reporting → backups → verify) | ☐ |
| S29.2 | Auto-restart after reboot/interruption (Docker restart policies + durable queues) | ◐ restart: unless-stopped + durable queues (compose not yet run on VPS) |
| S29.3 | No duplicate schedules after restart (idempotent repeatable job keys) | ☑ restart test |
| S29.4 | Waiting-for-credentials agents marked and auto-activated when credentials appear | ☑ unmetRequirements → waiting_dependency, rechecked each control loop |
| S29.5 | Switches: AFFILIATE_ENABLED, DROPSHIPPING_ENABLED, DIGITAL_SALES_ENABLED, PAYPAL_LIVE_ENABLED, SOCIAL_PUBLISHING_ENABLED, EMAIL_MARKETING_ENABLED, PAID_ADVERTISING_ENABLED, AUTOMATIC_SUPPLIER_ORDERING_ENABLED, AUTOMATIC_APPLICATIONS_ENABLED | ☑ MODULE_FLAGS all default false |
| S29.6 | Independent activation; affiliate + website don't depend on PayPal | ☑ affiliate path has no PayPal dependency |

## S30 — Development execution rules

| ID | Requirement | Status |
|---|---|---|
| S30.1 | Write actual code: frontend, backend, DB, migrations, APIs, importers, agent workers, admin, adapters, jobs, tests, Docker, deploy scripts, monitoring, docs | ☐ |
| S30.2 | Maintain files: CLAUDE.md, README.md, PROJECT_STATUS.md, IMPLEMENTATION_PLAN.md, AGENT_REGISTRY.md, INTEGRATIONS.md, DEPLOYMENT.md, SECURITY.md, BUSINESS_RULES.md, OWNER_ACTIONS.md, TEST_RESULTS.md, CHANGELOG.md, .env.example | ◐ created in Phase 1 |
| S30.3 | Persistent project task database (`project_tasks` table + PROJECT_STATUS.md) | ☐ |
| S30.4 | Checkpoint on context limits; never restart from scratch | ☐ (PROJECT_STATUS.md + git) |
| S30.5 | Reasonable reversible defaults, no routine approval requests | — |
| S30.6 | Continue independent tasks when blocked | — |
| S30.7 | Never claim integration complete until tested | HR.12 |

## S31 — Development phases

| Phase | Scope | Status |
|---|---|---|
| P1 Foundation | inspect env, architecture, DB, auth, admin dashboard, deploy infra, agent orchestration | ◐ in progress |
| P2 Catalogue | categories, products, merchants, affiliates, discovery, imports, validation, pricing, dedupe, product mgmt | ☐ |
| P3 Customer website | homepage, nav, catalogue, search, filters, detail, comparisons, assistant, accounts, wishlists, alerts | ☐ |
| P4 Integrations | affiliate networks, suppliers, registrations, feeds, commissions, digital delivery, PayPal sandbox, supplier orders | ⏳ mostly owner-dependent |
| P5 Acquisition | 40 tools, SEO automation, CMS, marketing agents, social, email, retention, referrals | ☐ |
| P6 Automation | 60 agents, schedules, inter-agent comms, tasks, reporting, cost controls, finance, owner centre | ☐ |
| P7 Validation | functional, integration, browser, responsive, checkout sandbox, pricing, import, agent recovery, load, backup restore, accessibility, data quality | ☐ |
| P8 Production | infra, domain/TLS, live services, verify, activate, begin operations | ⏳ needs VPS + domain |

## S32 — Acceptance criteria (30)

| # | Criterion | Status | Evidence |
|---|---|---|---|
| AC1 | Website works desktop + mobile | ◐ | screenshots desktop+mobile; full device QA pending |
| AC2 | Admin dashboard shows actual DB values | ☑ | api test overview |
| AC3 | Products importable from authorised sources | ☑ | A06 discovery test (stubbed network); real feeds after programme approval |
| AC4 | Duplicates identified | ☑ | A11 + dedupe tests |
| AC5 | Pricing calculates correctly | ☑ | core pricing tests |
| AC6 | Affiliate links preserve attribution | ☑ | /go test keeps tag=store-21 |
| AC7 | Affiliate vs direct distinguished | ☑ | offer action redirect vs add_to_cart |
| AC8 | Search handles large catalogues | ☑ | 50k search <500 ms |
| AC9 | DB supports ≥50,000 products | ☑ | 50k synthetic load test |
| AC10 | Updates don't duplicate listings | ☑ | re-import test |
| AC11 | Out-of-stock offers managed | ☑ | A14 stale/out-of-stock |
| AC12 | Customer alerts function | ◐ | alerts stored (api test); email sending needs SMTP |
| AC13 | All free tools functional | ◐ | 38 of 40 work (23 calculators, 15 catalogue); T12 and T16 await external sources and show the reason, no dead links |
| AC14 | AI recs reference real products | ◐ | assistant queries catalogue only; empty until real products |
| AC15 | Scheduled jobs run independently | ☑ | BullMQ schedulers test |
| AC16 | All 60 agents have implemented tasks | ◐ | 36 of 60; rest shown disabled with reason |
| AC17 | Agents survive restarts | ☑ | restart test |
| AC18 | Failed tasks retry safely | ☑ | failure → owner action → retry test |
| AC19 | Agent costs monitored | ☑ | agent_costs + A57 |
| AC20 | Owner action centre works | ☑ | continuation test |
| AC21 | SEO metadata correct | ◐ | metadata + JSON-LD on pages; Search Console pending |
| AC22 | Sitemaps contain eligible pages | ☑ | sitemap from indexable rows |
| AC23 | Payment sandbox tested | ⏳ | sandbox keys |
| AC24 | No live payments without authorisation | ☑ | live needs PAYPAL_ENV=live + PAYPAL_LIVE_ENABLED (core test); paid only on verified capture (checkout test) |
| AC25 | Digital purchases use secure delivery | ⏳ | digital delivery not built; rights gate A56 done |
| AC26 | Marketing respects consent | ◐ | consent endpoint; email marketing off |
| AC27 | Reports separate pending vs approved income | ☑ | finance test |
| AC28 | Backups verified | ☑ | A54 restore test |
| AC29 | No production secrets exposed | ☑ | .env ignored; only .env.example committed |
| AC30 | Production monitoring operational | ⏳ | needs server |

## S33 — Daily CEO report (8:00 AM IST)

| ID | Block | Fields | Status |
|---|---|---|---|
| S33.1 | Business | yesterday revenue, approved commissions, pending commissions, expenses, operating profit, verified cash receipts, monthly target progress | ◐ A60 report (finance from DB) |
| S33.2 | Product | active products, discovered, published, updated, removed, price changes, new merchants, pending applications | ◐ |
| S33.3 | Traffic | visitors, organic, social, returning, affiliate clicks, conversion, best sources, earnings/visitor | ◐ |
| S33.4 | Marketing | new content, videos, posts, email performance, search impressions/clicks, ad spend, profitable campaigns | ◐ marketing data empty until channels exist |
| S33.5 | AI agents | total, active, successful, failed, pending dependencies, AI expenses, infra health | ☑ |
| S33.6 | Owner actions | verifications, financial decisions, critical problems, recommendations | ☑ |
| S33.7 | Next 24h | planned tasks, product opportunities, marketing priorities, revenue opportunities | ◐ |
| S33.8 | Delivered to dashboard + approved channels at 08:00 Asia/Kolkata (02:30 UTC) | ☑ A60 cron 0 8 * * * Asia/Kolkata (test) |

## S34 — Final execution command

| ID | Requirement | Status |
|---|---|---|
| S34.1 | Real business, not a demo; all categories; not only frontend | — |
| S34.2 | No non-functional agents; no manual daily scripts; no dependence on chat session | ☐ server-side workers + cron in DB |
| S34.3 | Persistent server-side automation after session ends | ⏳ needs VPS |
| S34.4 | Build for 50k, scale to 1M+ | ☐ |
| S34.5 | All 60 agents with auto-startup | ☐ |
| S34.6 | Truthful reporting; never fabricate | HR.1/HR.8 |

---

## Divisions (owner 17 Dec 2026, beyond the 34-section spec)
- [x] D1 Division bar, landing pages, homepage strip, status badges — 0.9.0, tests packages/core/test/divisions.test.ts
- [x] D2 Early access lists per division — apps/api/test/divisions.int.test.ts
- [x] D3 RFQ request (business shopping request, double opt-in) — divisions.int.test.ts
- [x] D4 AI quotation analysis (LLM reads, deterministic compare) — core tests; live AI path not yet verified in production
- [x] D5 Budget planner (no AI) — divisions.int.test.ts
- [x] D6 Cheaper alternatives on product pages — divisions.int.test.ts
- [ ] D7 Business accounts, recurring orders for approval, multi-supplier cart, landed cost (Phase 2)
- [ ] D8 Supplier reliability scores (Phase 2, needs order history)
- [ ] D9 BuySense AI Pro subscription (awaiting owner price + terms)
- [ ] D10 Supplier network, AI negotiation, group buying, savings fee, public API (Phase 3, awaiting partners/legal)
- [x] D11 Partner prospect pipeline (A20 daily US-first, A16 affiliates, evidence for approval) — 0.9.1, apps/worker/test/ai.int.test.ts
- [x] D12 BuySense priced quotes on business RFQs, owner approves before sending — apps/worker/test/procurement.int.test.ts, apps/api/test/divisions.int.test.ts
- [x] D13 Weekly experiments measured by A61, owner keep/kill/extend — procurement.int.test.ts, divisions.int.test.ts
- [x] D14 Procurement section in the daily A60 report (10 mandate items) — procurement.int.test.ts
- [x] D15 Supplier outreach by A37 (owner: template OK, 50-75/day; ramp 25→50→75, opt-out, postal address, 2 follow-ups) — 0.9.4, apps/worker/test/outreach.int.test.ts, apps/api/test/supplier.int.test.ts
- [x] D16 Supplier accounts, verification, CSV catalogue, supplier quotes on RFQs, buyer comparison + proceed — 0.9.2, apps/api/test/supplier.int.test.ts
- [ ] D16b New-RFQ alerts to verified suppliers, supplier catalogue → shop import, written supplier commission terms (owner)
- [x] D17 API keys, rate limits, metering, REST API v1, MCP server, docs — 0.9.3, apps/api/test/developer.int.test.ts
- [x] D17c Independent API/MCP test with the official MCP SDK client + live smoke script — 0.9.5, apps/api/test/mcp-client.int.test.ts, apps/api/scripts/api-smoke.mjs
- [x] D18 Quotation PDF upload + comparison export (CSV, print/PDF) — 0.9.6, apps/api/test/divisions.int.test.ts, apps/web/test/web.test.ts
- [x] D15b Supplier discovery and outreach worldwide (12 regions, country rotation) — 0.9.7, apps/worker/test/outreach.int.test.ts
- [x] D16c US domestic fulfilment: portal supplier US items → shop after owner-recorded dropship agreement — 0.9.8, apps/api/test/supplier.int.test.ts
- [x] D19 Monetization plan step 1: plans, one-fee rule, public pricing, 30-day review — 0.9.9, packages/core/test/monetization.test.ts
- [x] D19c Division revenue view: earned vs expected commission, excludes pending/synthetic — 0.9.12, apps/api/test/supplier.int.test.ts
- [x] D19d GMV in daily report (paid shop + paid RFQ orders net of refunds, never revenue) + high-ticket B2B buyer targeting — 0.9.13, apps/worker/test/procurement.int.test.ts
- [x] D19e GMV strategy: buyer/partner targeting, pilot email, category supplier discovery, GMV evidence (PO/invoice/supplier confirmation) — 0.9.14, apps/worker/test/buyer-outreach.int.test.ts, apps/api/test/supplier.int.test.ts
- [x] D19f RFQ first answer within 20 min (indicative, labelled unverified) + buyer email ramp 75 +5/day to 400 with deliverability hold — 0.9.15, apps/worker/test/rfq-first-answer.int.test.ts, apps/worker/test/buyer-outreach.int.test.ts
- [x] D19f2 Request units, first answer needs most product words to fit, business confirmation text — 25 Dec, apps/api/test/divisions.int.test.ts, apps/worker/test/rfq-first-answer.int.test.ts, packages/core/test/request-units.test.ts
- [x] D16c A request made on a company page reaches that company; TEST requests hidden from suppliers — 26 Dec, migration 0117, apps/api/test/business-pages.int.test.ts, apps/worker/test/rfq-alerts.int.test.ts
- [x] R93/R103 Accounts from every country we work with; affiliate code kept and credited on India online orders — 27 Dec, migration 0119, apps/api/test/account.int.test.ts, affiliate.int.test.ts, india-checkout.int.test.ts, packages/core/test/world-countries.test.ts
- [x] D19g Free company finder (Wikidata + own-site crawler, robots.txt, role emails, MX, no-harvest notices, no EU), 250/250/250 mailbox split, supplier input sourcing — 0.9.16, apps/worker/test/company-crawler.int.test.ts, apps/worker/test/outreach.int.test.ts
- [x] D19h Supplier terms version 2027-01-01 (RFQ 1.5%, Business 2%, India desk 3%, savings 15%, floor 1.5%; suppliers keep their accepted version) — 0.9.17, packages/core/test/supplier-terms.test.ts, apps/api/test/supplier.int.test.ts
- [x] D19i Buyer email campaigns for daily tactics (tagged sends, per-campaign replies/opt-outs/RFQs, admin setter) — 0.9.18, apps/worker/test/buyer-outreach.int.test.ts, apps/api/test/supplier.int.test.ts
- [x] D19j SAM.gov public extract → company finder (US manufacturers/wholesalers as suppliers, retailers as buyers; own website only; monthly workflow; awaits owner's free key) — 0.12.3, apps/worker/test/company-crawler.int.test.ts
- [x] D19k Supplier price-list link read now + daily (https, public hosts, checked redirects, size/time limits, HTML refused) — 0.12.3, migration 0060, apps/api/test/supplier.int.test.ts
- [x] D19l Owner-named supplier added from own-site email (workflow "Add supplier") + services invite for testing/inspection labs — 0.12.4, apps/worker/test/outreach.int.test.ts
- [x] D19m BuySense fee set per RFQ (terms 2026-12-18), shown before quoting, never raised after a quote — 0.12.6, apps/api/test/supplier.int.test.ts, apps/worker/test/rfq-alerts.int.test.ts, packages/core/test/supplier-terms.test.ts
- [x] D19n Supplier form: searchable country + ship-to dropdowns with regions; CSV/.xlsx catalogue, PDF/.xls kept for the team; thank-you after registration — 0.12.6, apps/api/test/supplier.int.test.ts, packages/core/test/world-countries.test.ts
- [x] D19o "Buyer campaign" workflow: set buyer email campaigns without the admin browser, same rules as the admin endpoint — 0.12.8, apps/worker/test/buyer-outreach.int.test.ts
- [x] D19p Supplier verification first in Admin → Procurement with clear buttons; registration + verification emails from info@; Add supplier accepts an off-domain email only when shown on the company's own page — 0.12.9, apps/api/test/supplier.int.test.ts, apps/worker/test/outreach.int.test.ts
- [x] D19q "Send email from info@" workflow + owner_outbox, sent by the site mailer with cc — 0.12.10, apps/worker/test/outreach.int.test.ts
- [x] D19r All site emails as formatted HTML (bold, gaps, button, footer) with plain-text fallback; outreach templates rewritten — 0.12.11, apps/worker/test/outreach.int.test.ts
- [x] D19s Outreach copy: what we do for you / what we need from you; inline HTML, no attachments — 0.12.12, apps/worker/test/buyer-outreach.int.test.ts
- [x] D21a Buyer discovery feeds live campaigns (search per short campaign, product-word match, page-verified emails) — 0.12.13, apps/worker/test/buyer-outreach.int.test.ts
- [x] D21b A37 hourly 24/7 (discovery), emails weekdays 06-22 UTC, A37 AI share USD 0.60/day — 0.12.14, migration 0064, apps/worker/test/buyer-outreach.int.test.ts
- [x] D21c Supplier terms 2026-12-21: no % in contract, fees agreed per project/deal; verify without fee; limits 0.5-10% — 0.12.15, migration 0065, packages/core/test/supplier-terms.test.ts, apps/api/test/supplier.int.test.ts
- [x] D21d Crawler companies → emails: A37 never budget-paused (AI share per call), crawl every run in parallel, SAM buyers (role=buyer), Wikidata timeout — 0.12.16, apps/worker/test/buyer-outreach.int.test.ts, apps/worker/test/company-crawler.int.test.ts
- [x] D21e No fixed products/services: demand topics drive A37 buyer search + A20 supplier search; any-industry crawler sources — 0.12.17, apps/worker/test/buyer-outreach.int.test.ts, apps/worker/test/company-crawler.int.test.ts
- [x] D21f Contact discovery: crawler follows own-site contact/procurement links; daily contact-pipeline numbers with STARVED flag — 0.12.18, apps/worker/test/company-crawler.int.test.ts, apps/worker/test/procurement.int.test.ts
- [x] D21g Sales and import consultant programme: sign-up + code, RFQ ref linking, plain requirement without RFQ, share agreed per deal (no %), admin verify, partner outreach invite; payouts manual (founder) — 0.12.19, migration 0066, apps/api/test/consultant.int.test.ts, packages/core/test/consultants.test.ts, apps/worker/test/buyer-outreach.int.test.ts
- [x] D21g terms 2026-12-29: 24-48 hour search update, client recorded for 12 months, first dated registration counts, affiliates may introduce business buyers (owner card 29 Dec 2026). Evidence: packages/core/test/consultants.test.ts; the 12 months is applied by hand.
- [x] D21h Sign-up "registering as" dropdown (customer/business/supplier/consultant) with next step per kind — 0.12.20, migration 0067, apps/api/test/account.int.test.ts
- [x] D21i Every trade and item: A37/A20 rotate over all trade sectors (TRADE_SECTORS), generic emails, report search breadth — 0.12.21, apps/worker/test/buyer-outreach.int.test.ts
- [x] D21m-b A18 reads delivery-failure reports and suppresses bounced outreach addresses — 0.12.26, apps/worker/test/idle.int.test.ts
- [x] D21q Testing stream for Matestlab, 100/day inside the buyer cap, by industry, campaign 'testing' — 0.12.29, apps/worker/test/testing-stream.int.test.ts
- [x] D21r Every traded product: 70 sectors vs HS 1-97 + services, sector rotation fixes (buyer + A20 India) — 0.12.30, packages/core/test/trade-sectors.test.ts
- [x] D21s Supplier search on genuine buyer replies (max 10/day, AI reserve inside cap), A20 sweeps responding sectors first — 0.12.31, apps/worker/test/reply-supplier-search.int.test.ts
- [x] D21t Outreach volume: mail limit 1,000, no lost prospects on limit, send first every 15 min, MX check, award AI reserve — 0.12.32, apps/worker/test/outreach-volume.int.test.ts
- [x] D21u Worldwide company search: Wikidata skips US, page per country, back-off; safe URI decode — 0.12.33, apps/worker/test/wikidata-worldwide.int.test.ts
- [x] D21v MATEST test groups on partner page and testing emails; any manufacturer — 0.12.34, apps/worker/test/testing-stream.int.test.ts
- [x] D21w One search scope (all emailable countries, all trades except excluded) + report item 13 spread warning — 0.12.35, apps/worker/test/search-scope.int.test.ts
- [x] D21z Free business pages (/companies, consent, verified only, no private contact data) and a first buyer-match email to every new supplier; owner verify alert — 0.12.38, migration 0082, apps/api/test/business-pages.int.test.ts, apps/worker/test/supplier-welcome.int.test.ts
- [x] D22a Buyer leads by proof of need (asked now / won a contract / general; product, quantity, source link, date), first emails split 50/50 proven vs general with shortfall to general, Admin + report item 14 (owner 23 Dec 04:44-04:45 UTC). Evidence: worker test buyer-need-split. 'Asked' feed: next PR.
- [x] D22b No quote-by-time promise in outreach: 24-48 hours first results, quotes as suppliers reply (coordinator 23 Dec 05:05 UTC). Evidence: worker buyer-outreach/contract-awards, api consultant tests.
- [x] D22c Contract winners found free via own-site check (name + award postcode); no country over 25% of a day's first buyer emails (live check 23 Dec: 0/247 winners, 85% US). Evidence: worker award-sites-country-spread.
- [x] D22f Sales agents per country: Admin import of hand-found agents (own-site email, country rules, duplicate/opt-out skip), stop-reply suppression, country-specific partner email (needs or open tenders, no names, no %), free finder files forwarders/agents/trading houses as partners — evidence: apps/api/test/supplier.int.test.ts 'sales agents per country', apps/worker/test/buyer-outreach.int.test.ts (partner country email, partnerCountryNeeds), company-crawler.int.test.ts (partner role). Live: not yet deployed.
- [x] D22g Supplier emails lead with real buyer demand in their trade (requests vs buying signs worded differently, no buyer names, tender notice linked); matched suppliers first; /supplier open-request count (requests only). Evidence: TEST_RESULTS 23 Dec D22g.
- [x] D22h New-supplier welcome email: "buyer requests" only when real; public-source companies labelled as such; whole-word matching without broad words. Evidence: TEST_RESULTS 23 Dec D22h.
- [x] D22i Buyer email audit fixes before follow-ups (testing to makers only, arms names, local-service tenders, follow-up hold). Evidence: TEST_RESULTS.md 23 Dec D22i.
- [x] D22j Holiday sending calendar (US from 2 Jan with slow restart; others skip public holidays only). Evidence: TEST_RESULTS.md 23 Dec D22j.
- [x] D22k Proven leads first, general bounce guard (3% halve / 5% pause), quick opt-outs apart, held countries crawled last. Evidence: TEST_RESULTS.md 24 Dec D22k (tests; live not yet verified).
- [x] D22l Stricter free address checks, "not monitored" auto-reply, food/own-trade general pitch, provable sender facts, demand_focus weighting GCC/KE/BD/IN. Evidence: TEST_RESULTS.md 24 Dec D22l (tests; live not yet verified). Named human sender: D22m.
- [x] D22m Named sender (Anurag Srivastava, public phone) in automatic buyer and supplier email signatures; no job title. Evidence: TEST_RESULTS.md 24 Dec D22m (tests; live not yet verified).
- [x] D22d Posted buyer requirements: open tenders (UK Contracts Finder + 26 open-licence OCP registry publications) become "asked now" leads with an honest tender email. Evidence: worker open-tenders (4 tests); registry live counts pending deploy.
- [x] D21y Free sources first: PAID_AI_SEARCH fallback/off/on, routine paid search off, free contact and winner lookups, buyer replies matched to collected companies, paid only as fallback — 0.12.37, apps/worker/test/reply-supplier-search.int.test.ts, contract-awards.int.test.ts, ai.int.test.ts
- [x] D21x Country agents: free Wikidata search of every country daily, A20 5 countries per search, Admin by country — 0.12.36, migration 0081, apps/worker/test/wikidata-worldwide.int.test.ts
- [x] D21p Contract-award winners (UK CF, World Bank, AusTender) as buyers, emailed first about their contract, campaign 'award' — 0.12.28, apps/worker/test/contract-awards.int.test.ts
- [x] D21o Outreach worldwide except Pakistan, sanctioned, EU/EEA+CH (lawyer) and opt-in-law markets; countries take turns — 0.12.27, packages/core/test/outreach-countries.test.ts, apps/worker/test/outreach.int.test.ts
- [x] D21n "Are you overpaying?" one-quote check with real-offer savings only and one-click RFQ — 0.12.25, apps/api/test/divisions.int.test.ts
- [ ] D21ar Affiliate recruiting posts on our own Facebook and Instagram, 31 Dec to 5 Jan (migration 0127) — built, affiliate-recruit-posts.int.test.ts; tick when the first real post is seen
- [x] D21m A37 crawl-only runs at :05/:35/:50 (migration 0072), NAICS industry words in emails/report, bounce reports suppress addresses — 0.12.25, test/naics.test.ts, outreach.int.test.ts
- [x] D21l Personalised outreach: buyer emails name what the company buys or does; supplier subjects name their products; A/B invoice offer with per-variant results; demand-first email to RFQ-matched sellers — 0.12.24, buyer-outreach.int.test.ts, outreach.int.test.ts
- [x] D21k Consultants/partners contacted daily: partner search every 4th hour, up to 150 partner first emails/day ahead of buyers — 0.12.23, apps/worker/test/buyer-outreach.int.test.ts
- [x] D21j Max outreach: 600/day buyers, 200/day suppliers every day, reserve 200, holds kept; discovery uncapped with 1,000/day floor in report; buyers-as-sellers matched only on a confirmed RFQ — 0.12.22, migration 0068, apps/worker/test/outreach.int.test.ts, buyer-outreach.int.test.ts, procurement.int.test.ts
- [x] D20 Admin → Directory: per-division counts, lists of suppliers/customers/businesses/leads with search, filters, details, audited CSV export — 0.12.5, apps/api/test/directory.int.test.ts
- [ ] D19b Paid plans via PayPal subscriptions (awaiting founder OK per plan)
- [x] D16d RFQ alerts to verified suppliers (daily digest, opt-out) — 0.9.10, apps/worker/test/rfq-alerts.int.test.ts
- [x] D16e Supplier terms published + portal acceptance + agreed rates + expected commission on accepted quotes (owner item 8) — 0.9.11, packages/core/test/supplier-terms.test.ts, apps/api/test/supplier.int.test.ts
- [x] D18b Buyer email outreach 25/day, 8 non-EU countries (owner item 6) — 0.9.11, apps/worker/test/buyer-outreach.int.test.ts
- [ ] D17b Usage-based API pricing and billing (awaiting owner price decision)

## Growth features (owner 18 Dec 2026: comparison, Price Watch, reverse marketplace, business, extension, widgets, AI platforms)
- [x] G1 Product page comparison with total delivered cost (item + known delivery; unknown never guessed), sorted by total — 0.12.0, packages/core/test/purchase-tools.test.ts
- [x] G2 BuySense Price Watch: product, max price, preferred brand, delivery country, 30/60/90 days, source tracked; A40 hourly, brand filter — 0.12.0, migration 0059, apps/api/test/api.int.test.ts, apps/worker/test/shopping-agents.int.test.ts
- [x] G3 Reverse purchasing marketplace (RFQ → supplier quotes → compare → proceed, commission on completed orders) — already live (0.9.2–0.9.18)
- [x] G4 BuySense for businesses (10 owner categories) — already live (/business, buyer outreach segments, 0.9.13–0.9.14)
- [x] G5 Browser extension (MV3) source + zip + /extension install page; store listings — 0.12.0, apps/web/test/growth-tools.test.ts
- [x] G5c Extension on any website + research request with expected time when no comparison (owner 18 Dec) — 0.12.1, apps/web/test/growth-tools.test.ts, apps/api/test/api.int.test.ts, real Chromium load test
- [ ] G5b Chrome Web Store / Edge / Firefox listings (awaiting owner store accounts, OWNER_ACTIONS 8.1–8.3)
- [x] G6 Embeddable widgets (price, compare, recommend, budget, quote, watch) + loader + /widgets builder; only /embed frameable — 0.12.0, apps/web/test/growth-tools.test.ts, apps/server/test/server.int.test.mjs
- [x] G7 AI platforms: MCP create_price_watch + /v1/watches, OpenAPI file, JS SDK, n8n templates, /developers/integrations (Claude, ChatGPT connector/GPT Action, ERP) — 0.12.0, apps/api/test/developer.int.test.ts, mcp-client.int.test.ts
- [ ] G7b ChatGPT merchant/product-feed application, npm package, ERP marketplace connectors (awaiting owner accounts, OWNER_ACTIONS 8.4–8.5)

## Frontend redesign (owner 17 Dec 2026)
- [x] R1 Design system (navy/teal, Manrope + Inter, shared components) — 0.10.0
- [x] R2 Simpler header/nav, minimal checkout chrome — 0.10.0
- [x] R3 AI-first homepage with divisions, entry tiles, category cards, country-ranked picks (no commission input) — 0.10.0
- [x] R4 Search synonyms + any-word fallback — packages/core/test/listing-text.test.ts, apps/api tests
- [x] R5 AI assistant comparison cards and tables, honest no-match + sourcing request — 0.10.0, audit
- [x] R6 B2B/RFQ pages, simpler RFQ form, live vs coming-next — 0.10.0
- [x] R7 Product page cleanup from verified listing text, gallery, buy box, offer comparison — listing-text tests
- [x] R8 Two-column checkout with persistent summary — audit checkout journey (PayPal test double)
- [x] R9 Founder approval of the merge after before/after review (PR 20 merged 17 Dec)
- [x] R10 Categorisation rules v2 + one-off re-check of existing products — packages/core/test/category-rules.test.ts, apps/worker/test/categorisation.int.test.ts

## 75 permanent campaigns (owner, 24 Dec 2026)
- [x] C75.1 Exactly 75 permanent records with agent, status, next date and dependency — apps/worker/test/campaigns.int.test.ts
- [x] C75.2 Results counted from link tags and email logs only — same test
- [x] C75.3 Daily audit (A01) and GLOBAL CAMPAIGN PERFORMANCE in the A60 email — same test
- [ ] C75.4 Checked on the live site after deploy
- [ ] C75.5 File and photo upload on the quote form (campaigns 19, 49, 50)

## Spec observations (found while reading)

1. **S5 totals verified.** The 18 category targets sum to exactly 50,000 (checked in code). The planner rescales them proportionally for each milestone (1k, 5k, 10k, 25k).
2. **S10 pricing formula vs component list.** The component list includes "expected contribution" as a cost line, but the formula already solves for contribution via the margin term. The pricing engine treats target contribution only as the margin term, to avoid double-counting (which the spec also asks for).
3. **S15 / S3.B tension.** Dropshipping uses "our checkout via PayPal" while India-based PayPal accounts have historically had restrictions on receiving international payments and domestic INR payments. This must be verified from current PayPal documentation before any production activation (logged as an owner action).
4. **S16 vs S8.** Publishing up to 1,000 products/day while also not indexing thin pages means most imported pages will be `noindex` at first. That is correct behaviour, not a bug.
5. **S17.** Several platforms restrict automated posting to approved apps; each social agent stays "waiting for dependency" until the owner connects a business account and the app is approved.
