# Deployment (Hostinger VPS, Docker Compose)

> Starting without a VPS? Use [HOSTING_HOSTINGER.md](HOSTING_HOSTINGER.md) (Hostinger web hosting + free Neon Postgres). Move here when you outgrow it; no code changes needed.

Target: one Ubuntu 24.04 VPS (Hostinger KVM 2: 2 vCPU / 8 GB RAM is comfortable; KVM 1 works for the first months). Domain: **buysense.online**.

## 1. One-time server setup
```bash
# as root on the VPS
apt update && apt -y upgrade
apt -y install ca-certificates curl git ufw
curl -fsSL https://get.docker.com | sh
ufw allow OpenSSH && ufw allow 80 && ufw allow 443 && ufw --force enable
adduser --disabled-password --gecos "" deploy && usermod -aG docker deploy
```

## 2. DNS
At the registrar, create `A` records for `buysense.online` and `www.buysense.online` pointing at the VPS IPv4. Wait until `dig +short buysense.online` returns the IP.

## 3. Get the code and configure
```bash
su - deploy
git clone https://github.com/offeranurag-01/global-commerce-platform.git app && cd app
cp .env.example .env
# generate secrets
sed -i "s|^POSTGRES_PASSWORD=.*|POSTGRES_PASSWORD=$(openssl rand -hex 24)|" .env
sed -i "s|^APP_ENCRYPTION_KEY=.*|APP_ENCRYPTION_KEY=$(openssl rand -base64 32)|" .env
# make DATABASE_URL use the same password
PW=$(grep ^POSTGRES_PASSWORD= .env | cut -d= -f2) && sed -i "s|CHANGE_ME|$PW|" .env
nano .env   # set ACME_EMAIL; leave integrations blank until you have them
chmod 600 .env
```
(When the repo is private, use a deploy key or a fine-grained read-only token to clone.)

## 4. Start
```bash
docker compose up -d --build
docker compose ps            # migrate should show "exited (0)", the rest "running/healthy"
docker compose logs -f worker  # "[worker] started: N agents implemented, N schedules registered"
```
Caddy obtains TLS certificates automatically on first request to https://buysense.online.

## 5. Create the owner admin
```bash
docker compose exec -e ADMIN_EMAIL=you@buysense.online -e ADMIN_PASSWORD='a long unique passphrase' api node dist/create-admin.js
```
Sign in at https://buysense.online/admin. You will be asked to enrol an authenticator app (mandatory MFA).

## 6. Launch sequence (S29) — what happens automatically
`migrate` applies pending migrations (advisory-locked, checksummed) and seeds reference data → `worker` syncs the 60 agent definitions, recomputes dependency states, upserts one scheduler per agent (stable IDs, so restarts never duplicate), starts processing → `api` and `web` serve traffic → `caddy` terminates TLS. All long-running services use `restart: unless-stopped`, so they come back after a reboot. Redis runs with AOF persistence so queued jobs survive restarts.

## 7. Updating
```bash
cd ~/app && git pull && docker compose up -d --build
```

## 8. Staging
Use a second checkout with `COMPOSE_PROJECT_NAME=buysense-staging`, a separate `.env` (different DB password, `SITE_DOMAIN=staging.buysense.online`, all module switches off, `PAYPAL_ENV=sandbox`).

## 9. Backups and restore
- Agent A54 runs `pg_dump` daily at 21:00 UTC (02:30 IST) into the `backups` volume, keeps 14, and does a full restore test into a throwaway database every Sunday.
- Manual restore: `docker compose exec worker pg_restore --clean --no-owner --dbname="$DATABASE_URL" /backups/<file>.dump`
- Configure `BACKUP_OFFSITE_TARGET` so copies also leave the server (owner action 1.5).

## 10. Health
- `https://buysense.online/api/health` → `{ ok: true }`
- Agent A52 checks DB, Redis, API and web every 5 minutes and raises a critical owner action on failure.
