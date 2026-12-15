# Security (spec S27)

| Control | Implementation | Where |
|---|---|---|
| Authentication | scrypt password hashes (≥12 chars), random 256-bit session tokens stored only as SHA-256 hashes, httpOnly SameSite=strict cookies, 12 h expiry | `apps/api/src/auth.ts`, `security.ts` |
| Admin MFA | Mandatory RFC 6238 TOTP for every admin; admin API returns 403 until verified. Secret encrypted with AES-256-GCM | `AdminGuard` |
| RBAC / least privilege | Roles table; agents have explicit permission lists; the dashboard can only *narrow* agent permissions, never widen them | `agents.ts`, `admin.controller.ts` |
| Research vs money | Financial agents (A42, A44, A47, A48) never use an LLM; no LLM has refund or payment authority | test `financial agents never use an LLM` |
| Input validation | zod schemas on every API input; parameterised SQL only | controllers |
| Rate limiting | `@nestjs/throttler` global limit (default 120/min/IP); login and 2FA 10/min/IP; email-sending forms 5/min/IP plus a site-wide ceiling of 60 confirmation emails/hour; whole-site flood ceiling 300/min/IP | `app.module.ts`, `auth.ts`, `public.controller.ts`, `apps/server/shield.mjs` |
| Brute force | 10 wrong passwords in 15 min lock that account for 15 min (from any IP); 5 wrong 2FA codes end the session; unknown emails take the same time as known ones | `auth.ts` |
| Scanner blocking | Requests for paths BuySense never serves (`/.env`, `/.git`, `/wp-admin`, `*.php`, ...) get a fast 404 and are logged; 5 in 10 min block that source for 1 h. Private/proxy addresses are never blocked. `SHIELD_ENFORCE=false` is the emergency off switch | `apps/server/shield.mjs` |
| Threat watch | A55 runs hourly: probes, blocked sources, rate-limit hits, failed logins/2FA, lockouts, click bursts (20+ clicks/hour from one source are marked as bot clicks). Escalates to the owner only for sign-in attacks, bursts and heavy scanning. Admin → `/api/admin/security/summary` | `operations.ts`, `admin.controller.ts` |
| Visitor privacy in security logs | IPs are stored only as a keyed 16-hex hash (`security_events.ip_hash`, `affiliate_clicks.ip_hash`), deleted after 90 days | `packages/db/src/security-events.ts` |
| Consent abuse | The public consent endpoint only accepts opt-outs; opt-in needs the emailed double opt-in link | `public.controller.ts` |
| Headers | helmet on the API; on every page (shared hosting): HSTS, nosniff, referrer policy, CSP `frame-ancestors 'none'; base-uri 'self'; object-src 'none'`, COOP | `main.ts`, `apps/server/shield.mjs`, `Caddyfile`, `next.config.mjs` |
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
- Dependency audit runs in CI weekly (`pnpm audit --prod --audit-level high`) and Dependabot opens update PRs (`.github/dependabot.yml`).
- No CDN/WAF in front of Hostinger yet; for large floods put the domain behind Cloudflare's free plan (owner action).
- The GitHub repository is public: code is readable by anyone (no secrets are in it; checked 15 Dec 2026). Make it private when the build is done.
