# Local development

Read this when starting services, running the server or tests, or checking a change against a
running server. Machine-specific values (ports, how a given machine runs the server, log paths) stay out of the
repo.

## Services

The default is CONTRIBUTING.md's `docker compose up -d`: MariaDB on `:3306`, Redis on `:6379`,
Gotenberg on `:9000`. `.env.example` already matches it.

### MAMP Pro variant

On a Mac with **MAMP Pro**, MySQL and Redis come from MAMP instead, so skip the `mariadb` and `redis`
compose services:

| Service   | Source   | Where                                                          |
|-----------|----------|----------------------------------------------------------------|
| MySQL 5.7 | MAMP Pro | `127.0.0.1:3307` (**not** 3306), socket `/Applications/MAMP/tmp/mysql/mysql.sock` |
| Redis 6.0 | MAMP Pro | `127.0.0.1:6379`, no auth — enable it under MAMP Pro's extras   |
| Gotenberg | Docker   | `docker compose up -d gotenberg` → `:9000` (only needed for PDF printing) |

Because of the non-standard MySQL port, `.env` needs a line that **`.env.example` does not contain**:

```dotenv
DB_PORT=3307
```

Redis needs nothing — `REDIS_HOST`/`QUEUE_HOST` already default to `localhost:6379`, which is where
MAMP Pro puts it.

Two consequences of running MySQL 5.7 rather than the project's MariaDB 10.6:

- The `.env` DB user must be able to `CREATE DATABASE` and grant — the app provisions a fresh
  `bigcapital_tenant_<organizationId>` schema per organization at signup, so a scoped-down user fails
  at organization build, not at boot.
- MySQL 5.7's default `sql_mode` (`ONLY_FULL_GROUP_BY`, `STRICT_TRANS_TABLES`) is stricter than
  MariaDB's. If a financial report or aggregate query fails only locally, check `@@sql_mode` first.

## Running the server

`pnpm run server:start` is `nest start --watch` on `:3000`. It recompiles on change and survives
`pnpm run build:server`. A bare `node dist/main.js` does **not**: rebuilding replaces `dist/` under it
and the process dies without a word, so every request then fails to connect. When the server has to
run detached, send its output to a file you can read later:

```bash
cd packages/server && nohup pnpm start:dev > ../../.server.log 2>&1 &
tail -f .server.log
```

The HTTP API speaks snake_case and the server code camelCase (see
[architecture.md](architecture.md), "Case conversion"), so expect
`access_token`, not `accessToken`, in raw responses.

## Checking a change against the running server

Reuse the Playwright helpers instead of hand-rolling HTTP calls. They already know the sign-up,
organization-build and seeding payloads, including the enum values the DTOs reject.

- `e2e/_auth.ts` — `createOnboardedUser(apiBase, { location: 'GB', baseCurrency: 'GBP',
  timezone: 'Europe/London', fiscalYear: 'april' })` signs up, signs in and waits for the build.
- `e2e/_api.ts` — `API_BASE`, `readApiAuth()` (the session global setup saved), `fetchAccounts`,
  `createExpenseViaApi`, `createCustomerViaApi`, `createDeliveredInvoiceViaApi`, `createTaxRateViaApi` …

Write a throwaway spec in `e2e/` with `test` and `expect` from `@playwright/test`, run it with
`pnpm exec playwright test e2e/<file>.spec.ts`, and delete it afterwards. Only the server on `:3000`
is needed: global setup works through the API, and the webapp on `:4000` matters only to specs that
open a page. Global setup needs `SIGNUP_EMAIL_CONFIRMATION=false`.

## Tests


```bash
# Server unit tests (*.spec.ts co-located in src/)
cd packages/server && pnpm test
cd packages/server && pnpm test -- Roles.controller          # single file by pattern

# Webapp unit tests (Vitest, src/**/__tests__/*.spec.ts, node environment — pure functions only)
cd packages/webapp && pnpm test
cd packages/webapp && pnpm test -- Dashboard                 # single file by pattern

# Server API integration tests (test/*.e2e-spec.ts, run against a live DB + Redis)
cd packages/server && pnpm test:e2e                          # every spec; CI runs this in server_e2e when server/shared/CI files change
cd packages/server && pnpm exec jest --config ./test/jest-e2e.json --testRegex "items.e2e-spec.ts$" --forceExit

# Browser E2E (Playwright, needs server on :3000 and webapp on :4000)
pnpm run e2e:webapp
pnpm exec playwright test e2e/items.spec.ts
```

Each e2e spec file signs up a user and builds an organisation of its own (`test/init-app-test.ts`,
`test/_utils/org.ts`), so the suite needs no seeded data. CI's `server_e2e` job runs the whole suite
against a MariaDB and Redis of its own (`scripts/ci-e2e-services.sh`).

Each server e2e spec file gets its own BullMQ namespace (`QUEUE_PREFIX=e2e-<pid>-<random>`, set by
`test/setup-queue-prefix.ts`), so runs in several worktrees can share one Redis without building each
other's organisations. Their keys stay in Redis afterwards; clear them with
`redis-cli --scan --pattern 'e2e-*' | xargs -r redis-cli del` when nothing is running.

Playwright's `globalSetup` signs up a fresh user via the API, builds their organization, and writes
`e2e/.auth/user.json`; every spec reuses that session. `testIdAttribute` is `data-testId`.
