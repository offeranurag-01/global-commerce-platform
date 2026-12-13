# Security (spec S27)

| Control | Implementation | Where |
|---|---|---|
| Authentication | scrypt password hashes (≥12 chars), random 256-bit session tokens stored only as SHA-256 hashes, httpOnly SameSite=strict cookies, 12 h expiry | `apps/api/src/auth.ts`, `security.ts` |
| Admin MFA | Mandatory RFC 6238 TOTP for every admin; admin API returns 403 until verified. Secret encrypted with AES-256-GCM | `AdminGuard` |
| RBAC / least privilege | Roles table; agents have explicit permission lists; the dashboard can only *narrow* agent permissions, never widen them | `agents.ts`, `admin.controller.ts` |
| Research vs money | Financial agents (A42, A44, A47, A48) never use an LLM; no LLM has refund or payment authority | test `financial agents never use an LLM` |
| Input validation | zod schemas on every API input; parameterised SQL only | controllers |
| Rate limiting | `@nestjs/throttler` global limit (default 120/min/IP) | `app.module.ts` |
| Headers | helmet, HSTS, nosniff, frame-deny, referrer policy | `main.ts`, `Caddyfile`, `next.config.mjs` |
| Secrets | Only in `.env` on the server (chmod 600). DB stores secret *references* (`integration_credentials.secret_ref`), never values. `.env` is git-ignored | `.gitignore` |
| Payment safety | Orders marked paid only from verified capture / signed webhook (`payment_events.signature_verified`), unique provider event IDs (replay protection), idempotency keys on orders and supplier orders | schema `0001_foundation.sql` |
| Affiliate integrity | Links built only from approved templates and host allowlists; never overwrite another party's attribution; no hidden tracking | `affiliate-links.ts` |
| Prompt injection | External content (feeds, merchant pages, emails, PDFs) is data only. Agent permissions, budgets and financial rules are enforced in code, not prompts | design rule HR.11 |
| Retries / DLQ | BullMQ retries with exponential backoff; inter-agent tasks dead-letter after 5 attempts; stuck runs auto-failed after 60 min | `orchestrator.ts`, A59 |
| Audit | Logins, failed logins, MFA, every admin control action | `audit_logs` |
| Backups | Daily dump + weekly restore test | A54 |
| Privacy | Consent table; opt-out wins immediately; `users.deleted_at` deletion workflow; analytics only after consent | schema, `/consent` |
| Monitoring | A52 health (5 min), A55 security checks (admins without MFA, failed-login spikes, unsigned webhooks) | worker |

## Reporting a vulnerability
Email the owner at the security contact listed on `/legal/contact`.

## Known gaps (tracked in PROJECT_STATUS.md)
- Customer (non-admin) accounts UI not built yet.
- Off-site backups need owner-provided storage.
- Dependency audit (A55) does not yet run `pnpm audit`; GitHub Dependabot is recommended.
