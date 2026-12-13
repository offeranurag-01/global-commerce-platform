# Integrations

An integration is only marked **Working** after a test against the real service passes. Status values: Working · Built, untested against live service · Not built · Awaiting owner.

| Integration | Purpose | Status | Credentials | Evidence / next step |
|---|---|---|---|---|
| PostgreSQL 16 + pgvector | Primary database | Working | `DATABASE_URL` | worker + api integration tests |
| Redis 7 + BullMQ | Durable queues, schedules | Working | `REDIS_URL` | restart/no-duplicate test |
| Neon Postgres (free) | Database on shared hosting | Built, untested against live service | `DATABASE_URL` | same SQL as local Postgres 16; pgvector/pg_trgm/citext/pgcrypto all offered by Neon; verify on first deploy |
| Hostinger Web App (Node.js) | Website + API + tick endpoint | Built, untested against live service | — | `apps/server` runs locally under production build (146 MB RAM); Hostinger build of the pnpm monorepo to verify on first deploy |
| GitHub Actions (tick, backup) | Agent schedule, encrypted backups | Built, untested against live service | repo secrets | skip cleanly until secrets exist |
| Caddy / Let's Encrypt | TLS for buysense.online | Built, untested against live service | `ACME_EMAIL` | needs VPS + DNS |
| Owner notification webhook | Daily report, critical alerts | Built, untested against live service | `OWNER_NOTIFY_WEBHOOK_URL` | owner action 1.4 |
| Affiliate networks (Amazon, Awin, Impact, CJ, …) | Products, links, commissions | Not built · Awaiting owner | per network | 61 candidates seeded as `research_candidate`; nothing verified yet |
| Product feeds (CSV/XML/JSON) | Catalogue import | Not built | per network | next session |
| Dropshipping suppliers (CJ, Printful, Printify, …) | Supplier orders | Not built · Awaiting owner | per supplier | 21 candidates seeded |
| PayPal REST + webhooks | Direct checkout | Not built · Awaiting owner (sandbox keys) | `PAYPAL_*` | schema ready (payment_events, idempotency) |
| BillDesk | Direct checkout for buyers in India | Not built · Awaiting owner (merchant approval, UAT credentials, API docs) | `BILLDESK_*` | routing + flag done and tested; API adapter after approval |
| LLM provider | Assistant, content | Not built · Awaiting owner | `LLM_API_KEY` | assistant runs in deterministic mode meanwhile |
| SMTP / email provider | Alerts, campaigns | Not built · Awaiting owner | `SMTP_URL` | alerts queue as tasks until configured |
| Google Search Console | Search performance | Not built · Awaiting owner | `GOOGLE_SEARCH_CONSOLE_CREDENTIALS` | |
| YouTube / Meta / Pinterest / LinkedIn / X | Social publishing | Not built · Awaiting owner | per platform | `SOCIAL_PUBLISHING_ENABLED=false` |
| S3-compatible storage | Images, private downloads, off-site backups | Not built · Awaiting owner | `S3_*` | |
| Exchange-rate source | FX for pricing and display | Not built | — | table `exchange_rates` ready; choose an approved source |
