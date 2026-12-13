# Business rules

## Owner decisions (13 Dec 2026)
- Business models: **affiliate and dropshipping both built from the start** (digital products too, per spec). Each still goes live only when its activation gate passes (payment configured, supplier verified, delivery/returns/tax known, positive profit).
- Markets: **worldwide**. Affiliate offers can show wherever the programme allows; direct (dropship) sales open per country only when that country's gate passes.
- Niches: **all 18 categories**, per the S5 allocation.
- Payments: **PayPal for buyers outside India** (main focus is worldwide). **BillDesk for buyers in India**, built behind `BILLDESK_ENABLED` (off) until the owner's BillDesk approval. Indian PayPal accounts cannot take payments from buyers in India (domestic service closed 2021). Routing: `selectPaymentProvider` in packages/core/src/payments.ts.
- Hosting: start on **Hostinger web hosting + Neon** (no VPS yet); see HOSTING_HOSTINGER.md.


| Rule | Value / behaviour | Configurable where | Spec |
|---|---|---|---|
| Business models | `affiliate`, `software_affiliate`, `dropship`, `digital`, `print_on_demand`, `lead_gen` stored per offer | `offers.model` | S3 |
| Affiliate vs direct | Affiliate offers show "Buy from seller ↗" and redirect via `/go/:id`; direct offers use our cart. Never mixed in one cart | code | S3.I |
| Minimum selling price | `fixed / (1 − variable rate − target margin)`, rounded **up** to the cent | `offers.cost_breakdown` | S10.4 |
| Default target margins | Electronics 12–18%, Home 20–30%, Fashion 25–35%, Accessories 25–40%, Personalised 25–40%, Digital resale 40–70%, Industrial 10–25% | `DEFAULT_TARGET_MARGINS` (to move to DB) | S10.3 |
| Below minimum contribution | Find another supplier → consider affiliate offer → suspend. Never sell below minimum without an authorised exception | `decideDirectSale` | S10.7 |
| Affiliate prices | Merchant price shown as given, with "checked X ago". Never altered | code | S10.1 |
| Opportunity score | Demand 20, Contribution 20, Merchant reliability 15, Competitive 10, Delivery 10, Return risk 10, Search 5, Data quality 5, Recurring 5. Separate profiles for affiliate/software/digital/physical | `SCORING_PROFILES` | S9 |
| Publish threshold | 70/100; compliance checks override any score | `business_targets.publish_threshold` | S9.4–9.5 |
| Customer ranking | Relevance 40%, quality 25%, value 25%, preference 10%; unavailable = 0; commission not an input | `customerRank` | S9.6 |
| Daily caps | Research 5,000 · validate 1,000 · publish 1,000 | `business_targets` | S8.6 |
| Catalogue plan | 18 category targets summing to 50,000; rescaled for milestones 1k/5k/10k/25k/50k | `SPEC_CATEGORY_ALLOCATION`, `categories.target_count` | S5 |
| Direct-sale activation gate | Flag on + payment configured + supplier ordering verified + delivery cost known + returns established + tax addressed + funding limits + positive profit + country enabled | `directSaleBlockers` | S7.6, S14.5 |
| Indexing | Product indexable only if active, not merged, has an active offer, and ≥200-char description or ≥3 specs | A23 | S16.5 |
| Stale offers | Offer marked `stale` when `price_observed_at + freshness_ttl` (default 24 h) passes; product goes out-of-stock with no active in-stock offer | A14 | S8.3 |
| Digital goods | Cannot be active without `compliance.distributionRights = true` | A09, A56 | S4.4 |
| Social posts | Cancelled if scheduled without affiliate disclosure. Daily caps: Shorts 2, Reels 2, Facebook 2, Pins 5, LinkedIn 1, X 2 | `system_settings.social_daily_caps` | S17 |
| Paid ads | Budget 0; `PAID_ADVERTISING_ENABLED=false` | `budgets.paid_ads_monthly_usd` | S17 |
| Budgets | Implementation INR 75,000 · monthly tech INR 10,000 · AI USD 1.50/day | `budgets` | S24 |
| Budget breach | Non-essential LLM agents paused; customer, payment and health agents keep running | A57 | S24.6 |
| Revenue recognition | Approved commissions + paid direct/digital sales − refunds − expenses. Pending commissions shown separately; GMV excluded | `financeSummary` | S23 |
| Revenue targets | USD 1k / 5k / 10k / 100k+ monthly; profit USD 2k — objectives, not guarantees | `business_targets` | S2 |
| Daily report | 08:00 Asia/Kolkata, previous IST day | A60 | S33 |
