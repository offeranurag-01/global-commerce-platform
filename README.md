# BuySense — global AI commerce platform

Product discovery, price comparison, affiliate, dropshipping and digital-products platform with 60 logical operations agents. Production domain: **buysense.online**.

> Status: foundation built and tested, not yet deployed. See [PROJECT_STATUS.md](PROJECT_STATUS.md) and [OWNER_ACTIONS.md](OWNER_ACTIONS.md).

## Layout
| Path | What |
|---|---|
| `packages/core` | Pure domain logic: pricing, scoring, catalogue planning, module flags, 60-agent registry, dedupe, affiliate links, seed data |
| `packages/db` | SQL migrations, migration runner, seed, business metrics |
| `apps/worker` | BullMQ orchestrator and agent handlers (persistent, restart-safe) |
| `apps/api` | NestJS API: auth + MFA, admin control centre, catalogue, affiliate redirect, alerts, consent, analytics |
| `apps/web` | Next.js storefront, free tools, assistant, policies, admin dashboard |
| `infra/` | Caddy (TLS reverse proxy) |
| `docs/REQUIREMENTS_CHECKLIST.md` | Traceability for every requirement in the spec |

## Run locally
Requires Node 22, pnpm 10, PostgreSQL 16 with pgvector, Redis 7.
```bash
pnpm install && pnpm -r build
export DATABASE_URL=postgres://postgres:postgres@localhost:5432/buysense REDIS_URL=redis://localhost:6379 APP_ENCRYPTION_KEY=$(openssl rand -base64 32)
pnpm db:migrate && pnpm db:seed
(cd apps/api && node dist/main.js) &          # :4000
(cd apps/worker && node dist/main.js) &       # agents
(cd apps/web && API_INTERNAL_URL=http://localhost:4000 pnpm start)   # :3000
ADMIN_EMAIL=me@example.com ADMIN_PASSWORD='long passphrase here' node apps/api/dist/create-admin.js
```

## Tests
```bash
pnpm --filter @gacp/core test
pnpm --filter @gacp/web test
TEST_DATABASE_URL=postgres://…/buysense_test REDIS_URL=redis://localhost:6379/15 pnpm --filter @gacp/worker test
TEST_DATABASE_URL=postgres://…/buysense_test pnpm --filter @gacp/api build && pnpm --filter @gacp/api test
```
The integration tests **drop and recreate** the schema in `TEST_DATABASE_URL`; never point it at a real database.

## Docs
[DEPLOYMENT.md](DEPLOYMENT.md) · [SECURITY.md](SECURITY.md) · [BUSINESS_RULES.md](BUSINESS_RULES.md) · [AGENT_REGISTRY.md](AGENT_REGISTRY.md) · [INTEGRATIONS.md](INTEGRATIONS.md) · [IMPLEMENTATION_PLAN.md](IMPLEMENTATION_PLAN.md) · [TEST_RESULTS.md](TEST_RESULTS.md) · [CHANGELOG.md](CHANGELOG.md)
