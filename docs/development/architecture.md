# Architecture

Read this before changing server modules, tenant models, background jobs, domain events or webapp
data hooks, and whenever a field disappears between layers.

Monorepo: `packages/server` (NestJS API), `packages/webapp` (React SPA), and `shared/*`
(`@bigcapital/utils`, `@bigcapital/sdk-ts`, `@bigcapital/pdf-templates`, `@bigcapital/email-components`).

## Multi-tenancy is the backbone of the server

Every request carries an `organization-id` header. `ClsMiddleware` puts it into async-local storage;
auth puts `userId` there too. From those two values everything else is derived:

- **Two databases.** A shared *system* DB (`bigcapital_system`: tenants, system users, plans,
  password resets) and one *tenant* DB per organization (`bigcapital_tenant_<organizationId>`).
- `TenancyDB.module.ts` provides `TENANCY_DB_CONNECTION` as a **function** returning a per-tenant
  knex instance, built on demand from the CLS `organizationId` and memoized in an LRU cache.
- `TenancyModels/Tenancy.module.ts` registers every Objection model as a CLS-scoped provider keyed by
  class name. Inject them as `@Inject(SaleInvoice.name) private readonly saleInvoiceModel: TenantModelProxy<typeof SaleInvoice>`
  and **call the proxy** — `this.saleInvoiceModel().query(trx)`. A new model is not usable until it is
  added to the `models` array in that file.
- `TenancyContext` resolves the current tenant/system user. `UnitOfWork.withTransaction()` is the
  standard way to wrap writes in a tenant-DB transaction; pass the `trx` down through services and events.
- Tenant DB creation, migration and seeding happen through `TenantDBManager`/`BuildOrganization` when
  an organization is built (a queued job), not through the CLI.

**CLS does not survive into background jobs.** Producers get `{ organizationId, userId }` from
`TenancyContext.getTenantJobPayload()`, put it in the job payload, and every BullMQ processor is
`@UseCls()` + `Scope.REQUEST` and re-sets both values before doing anything.

## Server module anatomy

There are ~80 feature modules under `packages/server/src/modules/`, all following the same shape
(`SaleInvoices` is the fullest example):

```
Feature.controller.ts     thin HTTP layer: routes, Swagger decorators, guards, DTOs
Feature.application.ts    façade that fans out to the command/query services
commands/                 write operations, one service per use case
queries/                  read operations + *.transformer.ts response shaping
subscribers/              @OnEvent handlers for cross-cutting side effects
ledger/                   GL entry construction/writing for this transaction type
models/Feature.ts         Objection model
models/Feature.meta.ts    resource metadata (see below)
dtos/                     class-validator request DTOs and *Response.dto.ts
processors/               BullMQ queue workers
```

Controllers should not contain business logic — they call the `*.application.ts` façade.

## Domain events drive accounting side effects

`src/common/events/events.ts` is the single registry of event names (`onCreating`/`onCreated`/
`onEdited`/`onDeleted`/`onDelivered`/…). Commands emit them inside the transaction, and subscribers
in other modules react — writing GL entries, inventory transactions, auto-increment numbers, mail
jobs. This is how a sale invoice ends up posting to the ledger without `CreateSaleInvoice` knowing
about the ledger. When adding a transaction type, follow the same split: command emits, subscriber
writes GL/inventory.

## Model metadata powers generic listing/import/export

`*.meta.ts` files declare `fields`, `defaultSort`, `defaultFilterField`, and `exportable`/`importable`
flags. The `Resource`, `Views`, `DynamicListing`, `Import` and `Export` modules read that metadata to
provide advanced filtering, custom views, column pickers, CSV/XLSX import and export for every
resource generically. Adding a filterable/importable column usually means editing the meta file, not
the listing code.

## Auth and permissions

Three layers stack up: `MixedAuthGuard` (global — JWT bearer or API key; opt out with `@PublicRoute()`),
`AuthorizationGuard` (loads the tenant user's role and builds a CASL ability onto the request), and
`PermissionGuard` (enforces `@RequirePermission(action, subject)`). Controllers that need permissions
declare `@UseGuards(AuthorizationGuard, PermissionGuard)`.

API keys add a fourth layer: scopes. Every controller carries `@ScopeResource(...)` (or
`@RequireScope` on its routes), or is listed with a reason in `SCOPE_EXEMPT_CONTROLLERS` in
`modules/Auth/scopes/ScopeCoverage.spec.ts`; that spec fails for a new controller with neither.

Webhooks from third parties are `@PublicRoute()` controllers that check their own signature or
token. Their body arrives camel-cased like any other (see below), and `req.rawBody` exists only
under `main.ts` (`rawBody: true`), not in the e2e app from `test/init-app-test.ts`, so a webhook
must accept the parsed body too.

## Case conversion — expect snake_case at the boundaries

- knex is configured with `knexSnakeCaseMappers({ upperCase: true })`, so DB columns are snake_case
  and models are camelCase.
- Global `SerializeInterceptor` converts request bodies to camelCase and responses back to snake_case;
  `ToJsonInterceptor` and `ExcludeNullInterceptor` also sit in the global chain.
- So the HTTP API speaks snake_case while all server code speaks camelCase, and the webapp re-converts
  with `transformToCamelCase`. When a field "disappears" between layers, check this pipeline first.

## Webapp

Vite + React 18 + TypeScript, Blueprint.js v4 as the component library, `@/` aliased to `src/`.

- **Server state**: TanStack Query v5. Hooks live in `src/hooks/query/<resource>/` split into
  `queries.ts` and `query-keys.ts`, and call typed fetchers from `@bigcapital/sdk-ts` through
  `useApiRequest`/`useRequestQuery`. Mutations invalidate a shared set of keys (invoices also
  invalidate customers, items, settings, financial reports…) — follow the existing invalidation lists.
- **Client state**: Redux Toolkit (`src/store/`) plus redux-persist, mainly for auth/session,
  dashboard and per-view UI state.
- **Feature code** lives in `src/containers/<Area>/`, with global overlays registered under
  `containers/Dialogs/` and `containers/Drawers/` and opened by name.
- i18n via `react-intl-universal` with locales in `src/lang/` (en, ar, es, sv) and RTL support.
- `src/ee/` mirrors the server's `modules/EE` — enterprise-only features.
