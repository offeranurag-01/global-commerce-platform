# Project status

_Last updated: 13 Dec 2026 (end of build session 1). Update this file at the end of every session; the next session starts here._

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

## Checkout
PayPal checkout built and tested against a local stand-in; closed until the owner adds sandbox keys and confirms the direct-sale readiness items (OWNER_ACTIONS 4.2, 4.3a). BillDesk routing ready, adapter after approval.

## Catalogue
Feed importer live (Admin → Feeds). **Known limit:** the opportunity score (S9) gives 0 for customer demand until the site has search/traffic data, so imported products may stay in `research` below the 70 threshold at launch. The threshold is editable (PATCH /admin/targets/publish_threshold); decide with the owner before lowering it.

## Cuelinks (13 Dec)
API v3 live-verified 13 Dec (owner's self-test, all checks passed); programme is `integrated`, so A19 converts links and A47 syncs transactions. Amazon India is not affiliated on this channel; use Cuelinks merchants that are, or Amazon Associates directly. Next: feeds tied to the Cuelinks programme, and AFFILIATE_ENABLED=true.

## In progress / next (in order)
1. **Product importers** (S8): CSV/XML/JSON feed adapters with provenance, dedupe on import, rate limits → Agent A06. Needed as soon as the first programme approves.
2. **LLM provider abstraction** + cost metering → unlocks A16, A20, A25, A40 full mode (needs `LLM_API_KEY`).
3. **PayPal sandbox** integration: server-side create/capture, webhook signature verification, refunds (needs sandbox keys).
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
