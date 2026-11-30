# Coding standards

Read during review. These are the judgement calls no linter makes; anything mechanical belongs in a
check instead (see "Checks" in CLAUDE.md). Background on the patterns lives in
[docs/development/architecture.md](docs/development/architecture.md).

## Server

- **Command emits, subscriber writes.** A command saves its own rows and emits the event from
  `src/common/events/events.ts` inside the transaction. GL entries, inventory transactions,
  auto-increment numbers and mail jobs are written by `@OnEvent` subscribers, never by the command.
- **Ledger postings are found by their source transaction.** Anything outside the ledger that refers
  to a posting (a match, a reconciliation, a link, a cached figure) keys on the transaction it came
  from, `referenceType` and `referenceId`, never on an `accounts_transactions` row ID. Editing a
  transaction, or recomputing its inventory cost, deletes its ledger rows by reference and inserts
  new ones (`LedgerStorageService.deleteByReference`, then `commit`), so a row ID does not survive.
- **One transaction per write.** Wrap writes in `UnitOfWork.withTransaction()` and pass `trx` to
  every query and event. When a write depends on a total read from the same tables (a running tally,
  a remaining balance, a threshold), read it inside that transaction with a locking read.
- **A derived amount keeps its inputs.** When the server works an amount out (an allowance, a rate
  band, a tax), store what it was worked out from on the same row, so totals and audits are summed
  from the books rather than reverse-engineered from descriptions.
- **Errors use the module's shape.** Throw `ServiceError` with a key from the module's `ERRORS`
  constant, so the client gets a typed 400. A plain `Error` becomes a 500.
- **Request DTOs validate every field they accept.** A field that feeds a total or a report carries
  range and dependency validators (`@IsPositive`, `@Min`, `@ValidateIf`), not only a type.
- **New tenant models are registered** in the `models` array of
  `src/modules/Tenancy/TenancyModels/Tenancy.module.ts`.
- **Background jobs carry tenant context.** Producers put `TenancyContext.getTenantJobPayload()` in
  the payload; processors are `@UseCls()` and re-set `organizationId` and `userId` first.
- **Migrations are safe on existing rows.** New columns are nullable or defaulted to what every
  existing row already meant, and the migration opens with a comment saying so.
- **Strict-mode guarantees are not assumed.** The server tsconfig has `strictNullChecks` and
  `noImplicitAny` off; guard nulls explicitly.
- **Filterable, importable and exportable columns** are declared in the model's `*.meta.ts`, not in
  listing code.

## Webapp

- **Server state goes through `src/hooks/query/<resource>/`**: fetchers in `queries.ts`, keys in
  `query-keys.ts`. A mutation invalidates the same set of keys as its neighbours.
- **Every user-facing string is an intl key**, added to all four locales (en, ar, es, sv) with a real
  translation in each. English text in a non-English locale file is a finding.
- **English copy is British English** (organisation, colour, licence), in the app and in guides.
- **Wire types and shared constants have one source.** Reuse the hook's request and response types,
  and the existing constant lists (account types, vehicle types), rather than redeclaring them.
- **Never hand-edit `shared/sdk-ts/src/schema.ts`**; regenerate it.

## Public core

- **This repository is published as open source.** Code, comments, docs, test fixtures and commit
  messages describe the core only: they name no private app, repository, host, IP address or
  internal tool, and carry no site-specific values. A core feature that a closed app relies on is
  described in generic terms (an "installed app", a "billing service"). Internal material belongs
  in the closed app's own repository or a gitignored file.

## Product and company names

- The product is **Stewardry** in anything a customer or third party reads. "Bigcapital" names only
  the upstream project; the `@bigcapital/*` package names are internal and stay.
- Anything that names the company itself (statutory disclosures, terms, a privacy notice's data
  controller, invoices) says **"Budd and Todd Ltd, trading as Stewardry"**, exactly as Companies House
  holds it (company number 13766118). "eHull Labs Ltd" is not a real company and never appears.
- "eHull Labs" labels only the open-source maintainers and is never a party to a contract.
