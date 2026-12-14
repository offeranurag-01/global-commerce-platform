# Hosting on Hostinger web hosting (no VPS)

This is the **starter** deployment: zero extra cost beyond a Hostinger web hosting plan you already have. The code stays VPS-ready; moving to a VPS later is `DEPLOYMENT.md`, with no code changes.

## How it works

| Piece | VPS setup | Hostinger web hosting setup |
|---|---|---|
| Website + API | 2 containers behind Caddy | **One Node.js app** (`apps/server/server.mjs`): website, `/api/*`, `/go/*` |
| Database | Postgres container | **Neon** free Postgres (Hostinger web plans do not offer Postgres) |
| Agents | Always-on BullMQ worker + Redis | **Tick mode**: every 15 min a scheduled call to `POST /internal/tick` runs the agents that are due (Hostinger forbids background workers; Redis is not available) |
| Backups | Agent A54 runs `pg_dump` on the server | **GitHub Actions** `Backup` workflow: daily dump → restore test → encrypt → kept 30 days. A54 checks it happened |
| TLS | Caddy | Hostinger (free SSL) |

What tick mode keeps from the VPS design: the same agent code, same schedules from the dashboard, emergency pause, budget pause, dependency checks, retries with back-off then escalation, no duplicate runs (Postgres lock + one run per cron window). Tested in `apps/worker/test/tick.int.test.ts` and `apps/server/test/server.int.test.mjs`.

## Limits until there is a VPS (honest list)
- **Agents run every 15 minutes, not continuously.** "Every 5 minutes" agents (health) effectively run every 15. Each tick has ~90 s of work time; anything left runs next tick. Heavy jobs (large feed imports, 50k-product refreshes) will need the VPS.
- **Neon free plan:** 1 GB storage (roughly 50k–150k products without AI embeddings), 100 compute-hours/month, 5 GB data transfer/month, database sleeps after 5 min idle (first request after sleep is slower). Exceeding transfer suspends the database until next month. Fine for launch and the first approvals; upgrade or move to the VPS when traffic grows.
- **GitHub scheduled workflows** can start late or be skipped (observed 13–14 Dec: 2 runs in 18 hours instead of ~70), so use Hostinger's cron as the main trigger, and on public repos GitHub disables them after 60 days without repository activity. Hostinger's own cron (below) avoids both.
- **No Redis**: no shared cache or rate-limit store across processes (single process, so this is fine at this size).
- Hostinger stops any single request after 120 s.

## One-time setup (owner)

### A. Neon database (free)
1. Sign up at https://neon.com (GitHub login works). Create project **buysense**, Postgres 18 (if you pick another version, change the `postgres:18` images in `.github/workflows/backup.yml` to match), region **AWS Asia Pacific (Singapore)** (closest to India).
2. In the project's compute settings set autoscaling to **0.25 CU min and max** (keeps you inside the free compute hours).
3. Copy the **pooled** connection string (it contains `-pooler` and ends with `?sslmode=require`). This is `DATABASE_URL`. Do not paste it in chat or commit it.

### B. Hostinger Web App
1. Hostinger dashboard → **Websites → Create site → Web App → Import Git repository**, connect GitHub, pick `offeranurag-01/global-commerce-platform`, domain **buysense.online**.
2. Framework: **Other**. Node version **22.x**. Root directory: repository root (`/`).
3. Build command:
   `npx -y pnpm@10.28.0 install --frozen-lockfile && npx -y pnpm@10.28.0 -r build`
4. Entry file: `apps/server/server.mjs`
5. Environment variables (generate secrets on any computer with `openssl rand -base64 32`, or a password manager):

| Name | Value |
|---|---|
| `NODE_ENV` | `production` |
| `DATABASE_URL` | Neon pooled string from step A3 |
| `APP_ENCRYPTION_KEY` | 32 random bytes, base64 |
| `CRON_SECRET` | a different random value, at least 24 characters |
| `SITE_URL` | `https://buysense.online` |
| `CORS_ORIGINS` | `https://buysense.online` |
| `BACKUP_MODE` | `external` |
| `ADMIN_BOOTSTRAP_EMAIL` | your admin email |
| `ADMIN_BOOTSTRAP_PASSWORD` | a long passphrase (12+ chars). Remove both after first login |

All module switches stay off (they default to off when absent). Add integration keys later as they arrive; agents waiting for them activate on the next tick.
6. Deploy. On first start the app creates the tables, loads reference data and creates your admin. Then open https://buysense.online/admin, log in and enrol the authenticator app (MFA is mandatory).
7. Turn on Hostinger's free SSL for the domain if it is not on already.

### C. Agent schedule (pick one; both is fine, the lock prevents double runs)
- **Hostinger cron (recommended if your plan shows "Cron Jobs")**: Advanced → Cron Jobs → every 15 minutes, command:
  `curl -fsS -m 150 -X POST -H "x-cron-secret: YOUR_CRON_SECRET" https://buysense.online/internal/tick`
- **GitHub Actions**: repo → Settings → Secrets and variables → Actions → add `TICK_URL` = `https://buysense.online/internal/tick` and `CRON_SECRET` (same value as Hostinger). The `Agent tick` workflow then runs every 15 min.

### D. Backups
Repo → Settings → Secrets → Actions: add `DATABASE_URL` (Neon string, preferably the **direct**, non-pooler one) and `BACKUP_PASSPHRASE` (a long random passphrase; store it in your password manager, without it backups cannot be opened). Then Actions → **Backup** → Run workflow once. To restore: download the artifact, `gpg -d db.dump.gpg > db.dump`, `pg_restore --no-owner -d <target> db.dump`.

## Moving to a VPS later
Follow `DEPLOYMENT.md`; restore the latest backup into the VPS Postgres (or keep Neon by pointing `DATABASE_URL` at it), set `BACKUP_MODE` back to default, and remove the tick cron. Nothing in the code changes.
