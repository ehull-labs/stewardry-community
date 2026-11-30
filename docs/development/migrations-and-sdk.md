# Migrations, CLI and the API SDK

Read this when adding or running a migration, when a migration silently does not apply or knex says
"migration directory is corrupt", or when an endpoint's request or response shape changes.

## Migrations and CLI

The root-level scripts (`system:migrate:latest`, `tenants:migrate:latest`, …) wrap Lerna and are fine
for no-argument commands. `tenants:migrate:latest` and `tenants:migrate:rollback` run the **compiled**
CLI (`node dist/cli.js`) and refuse to run without a build, because tenant migrations only exist in
`dist/` (see below). For anything taking arguments, drive the nest-commander CLI directly:

```bash
cd packages/server
pnpm cli --help                             # list all commands
pnpm cli system:migrate:make <name>
pnpm cli tenants:migrate:make <name>
node dist/cli.js tenants:migrate:latest -t <organizationId>   # compiled CLI: tenant migrations
pnpm cli tenants:list
```

**Migration file extensions are not interchangeable and this trips people up.** Both knex instances
use `loadExtensions: ['.js']`.

- System migrations live in `packages/server/src/database/system/migrations` and must be **`.js`** —
  the config path is relative to cwd, so the ts-node CLI picks them up directly from `src/`.
- Tenant migrations live in `packages/server/src/database/tenant/migrations` and are **`.ts`** —
  their config path is `__dirname`-relative, so they are only found once compiled into `dist/`.
  Build the server (`pnpm run build:server`, or leave `nest start --watch` running) after adding one,
  otherwise it silently won't apply. Running them through ts-node (`pnpm cli tenants:migrate:latest`)
  fails with knex's misleading "migration directory is corrupt": use the compiled CLI.

## Regenerating the API SDK

`pnpm run generate:sdk-types` exports the server's Swagger doc to `shared/sdk-ts/openapi.json`,
regenerates `shared/sdk-ts/src/schema.ts`, and rebuilds the package. It needs MySQL and Redis up.
Never hand-edit `schema.ts`.
