# Integrations

An integration is only marked **Working** after a test against the real service passes. Status values: Working · Built, untested against live service · Not built · Awaiting owner.

| Integration | Purpose | Status | Credentials | Evidence / next step |
|---|---|---|---|---|
| PostgreSQL 16 + pgvector | Primary database | Working | `DATABASE_URL` | worker + api integration tests |
| Redis 7 + BullMQ | Durable queues, schedules | Working | `REDIS_URL` | restart/no-duplicate test |
| Neon Postgres (free, PG 18) | Database on shared hosting | Working | `DATABASE_URL` | live deploy 13 Dec: migrations + seed ran, site serving |
| Hostinger Web App (Node.js) | Website + API + tick endpoint | Working | — | buysense.online live 13 Dec; tick ran 21 agents, 0 failed |
| GitHub Actions (tick, backup) | Agent schedule, encrypted backups | Working | repo secrets | Backup run 49104172572: dump, restore check, encrypt, record passed |
| Caddy / Let's Encrypt | TLS for buysense.online | Built, untested against live service | `ACME_EMAIL` | needs VPS + DNS |
| Owner notification webhook | Daily report, critical alerts | Built, untested against live service | `OWNER_NOTIFY_WEBHOOK_URL` | owner action 1.4 |
| Awin (publisher 3186699) | Joined advertisers → programmes + cread.php link templates, product feeds, commissions | Built 14 Dec (`packages/db/src/awin.ts`), tested with a stubbed API · **live call not yet verified** (Admin → Settings → Test and sync Awin) | `AWIN_API_TOKEN` (OAuth token, ui.awin.com/awin-api), `AFF_AWIN` (publisher id), `AWIN_FEED_KEY` (feed key) | A19 every 6 h: joined advertisers become "Awin: <name>" programmes (approved), no-longer-joined ones are suspended; joined advertisers' feeds are registered with the key kept as `{env:AWIN_FEED_KEY}`. A47 daily: last 31 days of transactions; declined/deleted = reversed, paidToPublisher = paid |
| Affiliate networks (Amazon, Awin, Impact, CJ, …) | Products, links, commissions | Not built · Awaiting owner | per network | 61 candidates seeded as `research_candidate`; nothing verified yet |
| Product feeds (CSV/XML/JSON) | Catalogue import | Not built | per network | next session |
| Dropshipping suppliers (CJ, Printful, Printify, …) | Supplier orders | Not built · Awaiting owner | per supplier | 21 candidates seeded |
| PayPal REST + webhooks | Direct checkout (buyers outside India) | Sandbox connection verified (auth, order create, webhook registration); full approve → capture → webhook pending a first direct product | `PAYPAL_*` | Orders v2 create/capture with PayPal-Request-Id, webhook signature verification; logic tested against a local stand-in (`apps/api/test/checkout.int.test.ts`); sandbox test = AC23 |
| BillDesk | Direct checkout for buyers in India | Not built · Awaiting owner (merchant approval, UAT credentials, API docs) | `BILLDESK_*` | routing + flag done and tested; API adapter after approval |
| LLM provider | Assistant, content | Not built · Awaiting owner | `LLM_API_KEY` | assistant runs in deterministic mode meanwhile |
| Hostinger SMTP (info@buysense.online) | Price alerts (double opt-in), support replies, admin email test | Built and tested against a stand-in SMTP server · awaiting `SMTP_PASSWORD` in Hostinger and a live self-test | `SMTP_USER`, `SMTP_PASSWORD` (`SMTP_HOST`/`SMTP_PORT`/`MAIL_FROM`/`MAIL_DAILY_LIMIT` optional) | Without it, alert sign-up returns "not available yet"; marketing email (A36) also needs `EMAIL_MARKETING_ENABLED` |
| Cuelinks (channel 342266, existing account) | Affiliate links, commissions (coupons T16 later) | Channel verified 13 Dec · API v3 client built (`packages/db/src/cuelinks.ts`): ping, campaigns, `links/convert`, transactions · tested with a stubbed API only · **live API verified 13 Dec** (all 4 self-test checks; Amazon India returned affiliated=false for this channel) | `CUELINKS_API_KEY` (v3 scoped: read:campaigns, read:reports, read:transactions, read:offers, write:links), `CUELINKS_CHANNEL_ID` | A successful self-test marks the Cuelinks programme `integrated`. Then A19 converts links for offers of that programme through the API (max 200 per run; merchants Cuelinks says are not affiliated get no link) and A47 pulls transactions changed since its last run into the commission ledger (validated/payable/invoice_raised = approved, rejected = reversed). Needs `AFFILIATE_ENABLED=true`. The v2 key retires 31 Oct 2026 |
| Google Search Console | Search performance | Not built · Awaiting owner | `GOOGLE_SEARCH_CONSOLE_CREDENTIALS` | |
| YouTube / Meta / Pinterest / LinkedIn / X | Social publishing | Not built · Awaiting owner | per platform | `SOCIAL_PUBLISHING_ENABLED=false` |
| S3-compatible storage | Images, private downloads, off-site backups | Not built · Awaiting owner | `S3_*` | |
| Exchange-rate source | FX for pricing and display | Not built | — | table `exchange_rates` ready; choose an approved source |
