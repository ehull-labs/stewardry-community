# Billing-service connection

How an external billing service connects to the core: the routes it calls in on with a service
token, the signed system events the core posts to it, the entitlement check the core makes
before an app is used, and the signed launch that brings a person to it. The core holds no prices and no plan
definitions; the billing service decides what a plan is and tells the core the outcome.

## Configuration

| Variable                           | Purpose                                                              |
|------------------------------------|----------------------------------------------------------------------|
| `BILLING_SERVICE_URL`              | Where events are posted (`POST`).                                    |
| `BILLING_SERVICE_TOKEN`            | The token the billing service calls in with. Must not start `bc_`.   |
| `BILLING_SERVICE_SIGNING_SECRET`   | Signs outbound events and entitlement checks. Keep it different from the token. |
| `BILLING_SERVICE_ENTITLEMENTS_URL` | Where entitlement checks go (`GET`).                                 |
| `BILLING_SERVICE_LAUNCH_URL`       | Where a person is sent to manage billing. Reached from their browser. |
| `BILLING_LAUNCH_SECRET`            | Signs that launch. Must differ from `MARKETPLACE_LAUNCH_SECRET`.     |

Blank counts as unset. Events go out only when both `BILLING_SERVICE_URL` and
`BILLING_SERVICE_SIGNING_SECRET` are set. Entitlement checks run only when both
`BILLING_SERVICE_ENTITLEMENTS_URL` and `BILLING_SERVICE_SIGNING_SECRET` are set; without them every
app is allowed, so the core logs a warning at start-up if `BILLING_SERVICE_URL` is set but checks
are off. Launches are available only when both `BILLING_SERVICE_LAUNCH_URL` and
`BILLING_LAUNCH_SECRET` are set. The inbound routes accept nothing unless `BILLING_SERVICE_TOKEN` is set. With none of them
set the core behaves as if no billing service existed. The URLs are operator configuration, so they
may point at a private address and are not held to the public-address rule tenant webhooks follow.

## Inbound: routes the billing service calls

All under `/billing-service/organizations/:organizationId`, where `:organizationId` is the
organisation's public id (the `organization-id` header value elsewhere in the API). Every request
carries `Authorization: Bearer <BILLING_SERVICE_TOKEN>`; no `organization-id` header is needed.

- Missing, wrong or unconfigured token: `401`.
- Unknown organisation: `404`.
- Each call acts as the organisation's owner.
- The token works on these routes only. Anywhere else in the API it gets `401`.

Bodies and responses use snake_case keys, like the rest of the API.

| Method & path                   | Body                                                         | Response |
|---------------------------------|--------------------------------------------------------------|----------|
| `PUT plan`                      | `{ plan_code, features, limits, uncounted_roles? }`          | the stored record |
| `GET plan`                      | –                                                            | the stored record, or `404` if none was ever set |
| `GET usage`                     | –                                                            | `{ period_start, period_end, counters }` |
| `GET members`                   | –                                                            | `{ members: [...] }` |
| `POST members`                  | `{ email, role_id }`                                         | `201 { id, system_user_id, email, role_id, invited_at }` |
| `DELETE members/:memberId`      | –                                                            | `{ id }` |
| `PUT members/:memberId/deactivate` | –                                                         | `{ id, active: false }` |
| `PUT members/:memberId/activate`   | –                                                         | `{ id, active: true }` |
| `GET roles`                     | –                                                            | `{ roles: [...] }` |
| `POST roles`                    | `{ role_name, role_description, permissions: [{ subject, ability, value }] }` | `201 { id, name, slug }` |
| `PUT members/:memberId/role`    | `{ role_id }`                                                | `{ id, role_id }` |
| `GET company-profile`           | –                                                            | `organization_name`, register dates and `last_accounts_type`, or `{ organization_name, found: false }` |
| `POST archive`                  | –                                                            | `{ status, message }` |

`last_accounts_type` is the register's `accounts.last_accounts.type`, or `none` if the company has
filed nothing. It's stored when the company is verified or refreshed, so a profile verified before
the field existed leaves it out until its next refresh; that absence means unknown, not `none`.

One route spans organisations, so it sits on the prefix itself and takes the same token:

| Method & path                          | Query                       | Response |
|----------------------------------------|-----------------------------|----------|
| `GET /billing-service/organizations`   | `page` (from 1), `page_size` (default 100, at most 200) | `{ organizations: [...], pagination: { page, page_size, total } }` |

### The plan record

```json
{
  "plan_code": "any-opaque-code",
  "features": ["desktop"],
  "limits": { "invoices_per_month": 20, "members": 3 },
  "uncounted_roles": [4, "some-role-slug"]
}
```

- `plan_code`: string, 1–100 characters, opaque to the core.
- `features`: array of strings, at most 100. The core checks a feature by name, e.g. `desktop`.
- `limits`: object mapping a snake_case limit name to a whole number of zero or more. A name left
  out is unlimited. Limit names match the usage counters below.
- `uncounted_roles`: optional array of role ids (integers) or role slugs (strings) whose members
  don't count towards `members`. Defaults to `[]`.

`PUT` replaces the record whole and takes effect at once (every server process drops its cached
copy, and its cached app answers for the organisation, over Redis). The
response, and `GET plan`, return the same four fields plus `updated_at`. Malformed bodies get `400`.

Once a record exists it decides the organisation's features, in place of any older
subscription-based plan. Features are only enforced while `PLAN_ENTITLEMENTS_ENFORCED` is on.

Without a record, an organisation is held to `PLAN_DEFAULT_LIMITS` (strict when unset: one member
and nothing counted) and has only its subscription's features, if any, so set the record as soon
as `organization.created` arrives.

### What the record enforces

While `PLAN_ENTITLEMENTS_ENFORCED` is on, new work is refused with `403`; reading and editing what
already exists never is. Off, nothing is refused. Limit checks on creation hold a per-counter row
lock for the creating transaction, so concurrent creates can't overshoot a limit.

Limits: `invoices_per_month` (sale invoices and sales receipts), `bills_per_month` (bills and
expenses), `bank_accounts`, `members`. A limit of `0` allows
none.

`api_requests_per_minute` is a rate, not a count: requests made with the organisation's plain API
keys (not the web app, the desktop app or marketplace apps) share that many a minute, and past it
get `429` with a `Retry-After` header in seconds. Left out, there is no API rate limit beyond the
global throttle. Past one, the answer is:

```json
{ "errors": [{ "statusCode": 403, "type": "PLAN_LIMIT_REACHED", "message": "...",
  "payload": { "limit": "invoices_per_month", "max": 20, "used": 20 } }] }
```

For `members`, `used` also counts pending invites when inviting, reactivating a member or moving
one to a counted role. Accepting an invite is refused only when joined members fill the limit. A
bulk invite answers `200` and reports a refusal per invite in `failed_invites`, as
`{ email, error, code, payload }`; `code` and `payload` are left out of a failure that has no code.

| Feature          | Refused when                                                               |
|------------------|----------------------------------------------------------------------------|
| `multi_currency` | adding a currency, or a customer, vendor, account, expense or manual journal in anything but the base currency; creating a sales or purchase document for a customer or vendor in another currency |
| `inventory`      | creating an inventory item, turning an item into one, or adjusting stock   |
| `branches`       | activating branches, creating a branch, or creating a document tagged with a branch |
| `warehouses`     | activating warehouses, creating a warehouse or a transfer, or creating a document tagged with a warehouse |
| `bank_feeds`     | starting or finishing a live bank feed connection, or syncing one (bank feed webhooks are acknowledged and ignored) |
| `api`            | creating or rotating a plain API key (one made under API keys, for no client and no app), every request made with one, and creating a webhook subscription. Desktop keys need `desktop` and marketplace app keys their app's entitlement instead. Webhook deliveries of an organisation without `api` wait, without using up attempts, and go out once it has `api` again; an app's own subscriptions never wait. Keys are never revoked or deleted for this |

Editing a role listed in `uncounted_roles` is refused with `403` `ROLE_NOT_EDITABLE_ON_PLAN`.

```json
{ "errors": [{ "statusCode": 403, "type": "FEATURE_NOT_IN_PLAN", "message": "...",
  "payload": { "feature": "branches" } }] }
```

### Usage counters

```json
{
  "period_start": "2026-10-01T00:00:00.000Z",
  "period_end": "2026-11-01T00:00:00.000Z",
  "counters": {
    "members": 2,
    "invoices_per_month": 14,
    "bills_per_month": 3,
    "bank_accounts": 2
  }
}
```

- `members`: active users who have accepted their invite, not counting members of
  `uncounted_roles`. Pending invites are not counted.
- `invoices_per_month` (sale invoices and sales receipts), `bills_per_month` (bills and
  expenses): created in the current UTC calendar month
  (`period_start` inclusive to `period_end` exclusive), whatever their status.
- `bank_accounts`: bank and cash accounts the customer added. The accounts every organisation is
  seeded with don't count.

Counted fresh on every call. Needs the organisation's database, so it fails before the
organisation has been built.

### Members

Each entry: `{ id, system_user_id, email, first_name, last_name, active, invited_at,
invite_accepted_at, role: { id, slug, name } }`. Fields with no value are `null`. `id` is the
member id used by the `members/:memberId` routes and carried in member events.

**Inviting** emails the person a link, as the invite screen does. They count as a member only once
they accept. The answer is the same whether or not the email already has an account.

| Answer | When |
|--------|------|
| `404`  | `role_id` names no role. |
| `400` `EMAIL_EXISTS` | The email is already a member here, pending or joined. Read `GET members` to find them; this is also what a retried invite gets. |

One person has one account, however many organisations they belong to. Someone new sets a password
when they accept. Someone with an account signs in as themselves to accept, and keeps their password,
their account id and their other organisations. `system_user_id` is set from the moment of the
invite, so for someone with an account it is that account's id even while the invite is pending.
Their role, `active` flag and member id are separate in each organisation.

**Removing** ends the person's place in this organisation and withdraws a pending invite, so its link
stops working. Their sessions and API keys stop working here straight away, and those API keys are
revoked. Their account is deleted only if it existed for this organisation alone: created by its
invite, with no other organisation or pending invite. Otherwise the account and its other
organisations are left alone. **Deactivating** keeps them listed with `active: false` and is what to
use for someone who may come back. It applies to this organisation only: they can still sign in if
they belong to another, and someone with no other organisation has nowhere to sign in to. Deactivating
and activating are safe to repeat. The owner can be neither: `400 CANNOT_REMOVE_OWNER`. An unknown
member is `404`.

### Roles

Each entry of `GET roles`: `{ id, name, slug, description, predefined, permissions: [{ subject,
ability, value }] }`. `name` is stored text, so the predefined roles show a translation key; tell them
apart by `slug` (`admin`, `staff`). Roles you create have no slug.

**`POST roles` does not reject a duplicate name**: two calls make two roles. To retry safely, read
`GET roles` first and reuse a role with the name you meant to create.

`permissions` must use these exact, case-sensitive names, or the whole request gets
`400 INVALIDATE_PERMISSIONS` listing the bad ones.

| `subject` | `ability` |
|-----------|-----------|
| `Account` | `View`, `Create`, `Edit`, `Delete`, `TransactionsLocking` |
| `ManualJournal` | `View`, `Create`, `Edit`, `Delete` |
| `Cashflow` | `View`, `Create`, `Delete` (there is no `Edit`) |
| `Item`, `Customer`, `Vendor`, `Expense`, `Bill`, `PaymentMade`, `PaymentReceive`, `SaleEstimate`, `SaleReceipt`, `TaxRate`, `InventoryAdjustment` | `View`, `Create`, `Edit`, `Delete` |
| `SaleInvoice` | `View`, `Create`, `Edit`, `Delete`, `bad-debt` |
| `CreditNote`, `VendorCredit` | `View`, `Create`, `Edit`, `Delete`, `Refund` |
| `Report` | one per report: `read-balance-sheet`, `read-trial-balance-sheet`, `read-profit-loss`, `read-journal`, `read-general-ledger`, `read-cashflow`, `read-ar-aging-summary`, `read-ap-aging-summary`, `read-purchases-by-items`, `read-sales-by-items`, `read-customers-transactions`, `read-vendors-transactions`, `read-customers-summary-balance`, `read-vendors-summary-balance`, `read-inventory-valuation-summary`, `read-inventory-item-details`, `read-cashflow-account-transactions`, `read-sales-tax-liability-summary` (there is no `View`) |
| `InstalledApp` | `Launch` |
| `Preferences` | `Mutate` |
| `AuditLog` | `View` |
| `Attachment` | `View`, `Create`, `Delete` |
| `Role` | `View`, `Create`, `Edit`, `Delete` |
| `Warehouse` | `View`, `Create`, `Edit`, `Delete` |

The VAT return report is read with `read-sales-tax-liability-summary`.

What the abilities reach:

- **`Account` `TransactionsLocking`**: all four writes under `/transactions-locking`.
- **`Cashflow` `Create`/`Delete`**: everything under `/banking`, including rules and categorising.
- **`InstalledApp` `Launch`**: opening an installed app. Installing and removing apps need
  `Preferences` `Mutate`, like inviting and changing members, organisation settings, currencies,
  branches, warehouses, imports, opening billing, checkout and the Companies House lookup.
- Reading lists that have no ability of their own, such as members, is open to every member.

An accountant, who may post journals and lock periods:

```json
{ "subject": "<each book subject>", "ability": "View", "value": true },
{ "subject": "Report", "ability": "<each report ability>", "value": true },
{ "subject": "ManualJournal", "ability": "Create", "value": true },
{ "subject": "ManualJournal", "ability": "Edit", "value": true },
{ "subject": "ManualJournal", "ability": "Delete", "value": true },
{ "subject": "Cashflow", "ability": "Create", "value": true },
{ "subject": "Cashflow", "ability": "Delete", "value": true },
{ "subject": "Account", "ability": "TransactionsLocking", "value": true },
{ "subject": "InstalledApp", "ability": "Launch", "value": true }
```

An accountant reviewing only takes the first two lines. The book subjects are `Account`,
`ManualJournal`, `Cashflow`, `Item`, `InventoryAdjustment`, `Customer`, `Vendor`, `SaleEstimate`,
`SaleInvoice`, `SaleReceipt`, `CreditNote`, `PaymentReceive`, `Bill`, `VendorCredit`, `PaymentMade`,
`Expense` and `TaxRate`.

A role created here appears on the core's invite screen and can be edited there.

### Organisations

Each entry of `GET /billing-service/organizations`: `{ organization_id, tenant_id, name,
owner_user_id, built_at, archived_at, created_at }`; an organisation that hasn't
been built has a `null` `name`. Ordered oldest first, so pages already read don't shift.

### Company profile

`{ found: true, incorporation_date, accounting_reference_day, accounting_reference_month,
last_accounts_made_up_to, next_accounts_period_start, next_accounts_period_end, next_accounts_due,
fetched_at }`, with any overrides a person typed applied. Null fields are left out. Without a
verified company record: `{ found: false }`.

### Archiving

`POST archive` dumps the organisation's database to storage, reads the stored copy back to check
it, drops the database and marks the organisation archived. It answers when that is finished, so
allow it time; the core never archives anything by itself. There is no route to restore: the next
person to sign in to the organisation restores it, before they reach the dashboard.

| Answer | Meaning |
|--------|---------|
| `200 { status: "archived", message }` | Done. |
| `200 { status: "already_archived", message }` | It was archived already. Nothing was done. |
| `409` `ORGANIZATION_NOT_BUILT` | It has no database yet, so nothing to archive. |
| `409` `ORGANIZATION_ARCHIVE_BUSY` | It is being built, archived or restored. Try again. |
| `500` `ORGANIZATION_ARCHIVE_FAILED` | Not archived. The organisation is as it was, and open again. The one exception says so in `message`: the dump is safe and the organisation archived, but its database could not be dropped. |

Errors have the usual `{ errors: [{ type, message }] }` shape. `archive` needs no plan record and
touches none; plan records live outside the organisation's database and survive archiving. While
an organisation is archived, the routes needing its database (`usage`, `members`, `roles`,
`company-profile`) fail, and its users' open sessions get `401` with type `ORGANIZATION_ARCHIVED`.

Dumps go to `ORGANIZATION_ARCHIVE_DIR` when set, otherwise to `S3_BUCKET`. With neither, archiving
fails and nothing changes. A dump is deleted once its organisation has been restored and checked,
or when the organisation is deleted.

## Outbound: signed system events

The core posts each event once, as JSON, to `BILLING_SERVICE_URL`. Delivery is queued and
retried on anything but a `2xx` answer (including timeouts after 10 seconds): 6 attempts in all,
with exponential backoff starting at 5 seconds. A retry is the same event with the same `id`, so
receivers should de-duplicate on it. Events are queued only after the change they describe is
committed. Order between events is not guaranteed.

### Headers

| Header                    | Value                                                  |
|---------------------------|--------------------------------------------------------|
| `Content-Type`            | `application/json`                                     |
| `X-Billing-Event`         | the event type, e.g. `organization.created`            |
| `X-Billing-Delivery`      | the event `id`                                         |
| `X-Billing-Organization`  | the organisation's public id                           |
| `X-Billing-Timestamp`     | Unix time in seconds when this attempt was signed      |
| `X-Billing-Signature`     | `sha256=<hex>`                                         |

### Verifying the signature

`hex = HMAC-SHA256(BILLING_SERVICE_SIGNING_SECRET, "<X-Billing-Timestamp>.<raw body>")`, over the
exact bytes received. Compare in constant time, and reject timestamps too far from your clock
(five minutes is a reasonable window) to stop replays. This is the same scheme tenant webhooks use.

```js
const expected = 'sha256=' + crypto
  .createHmac('sha256', secret)
  .update(`${req.headers['x-billing-timestamp']}.${rawBody}`)
  .digest('hex');
```

### Envelope

```json
{
  "id": "5b0c4f0e-6a0e-4c1e-9d55-1f0c2a3b4c5d",
  "type": "member.joined",
  "occurred_at": "2026-10-30T09:15:02.123Z",
  "organization_id": "abc123",
  "data": { }
}
```

### Event types and `data`

| Type                       | When                                                         | `data` |
|----------------------------|--------------------------------------------------------------|--------|
| `organization.created`     | A user signs up (`source: "signup"`) or creates another organisation (`source: "workspace"`). | `{ tenant_id, source, referral_code, owner: { user_id, email, first_name, last_name } }` |
| `organization.deleted`     | An organisation is deleted.                                  | `{ tenant_id }` |
| `organization.archived`    | An organisation is archived.                                 | `{ tenant_id }` |
| `organization.restored`    | An archived organisation is restored.                        | `{ tenant_id }` |
| `member.joined`            | An invite is accepted (`reason: "invite_accepted"`) or a member who had joined is reactivated (`reason: "activated"`). | `{ member_id, user_id, email, role_id, reason }` |
| `member.left`              | A member who had joined is deactivated (`reason: "inactivated"`) or an active one deleted (`reason: "deleted"`). | `{ member_id, user_id, email, role_id, reason }` |
| `member.role_changed`      | A member's role changes, by any route.                       | `{ member_id, user_id, email, role_id, previous_role_id }` |
| `app.installed`            | A marketplace app is installed (or reinstalled).             | `{ app_slug, installation_id }` |
| `app.uninstalled`          | An installed app is removed.                                 | `{ app_slug, installation_id }` |
| `company_profile.changed`  | The register record is fetched again (`source: "register"`) or the organisation's details are edited (`source: "organization"`). | `{ source }` |

- `referral_code` is the `ref` parameter of the sign-up link (at most 64 characters), or `null`.
- `member_id` is the member id from `GET members`; see below for `user_id`.
- `organization.created` carries no name: at sign-up the organisation has none yet. Read it from
  `GET company-profile` or the organisation list once it is built.
- `company_profile.changed` says only that something changed; read `GET company-profile` for the
  values.

### Which user id is which

There are two ids, and they differ.

| Id | Where it appears | What it is |
|----|------------------|------------|
| Account id | `user_id` on member events, `owner.user_id`, `owner_user_id`, `system_user_id` on members, `user_id` from sign-in | The person's account. The same number everywhere. |
| Member id | `id` on members, `member_id` on member events, `:memberId` in routes | Their place in this one organisation. |

Key people by account id, and call the routes with the member id. An app launch carries the account
id as `uid` only on a listing set to; see [the app launch](#outbound-signed-app-launch).

One person in two organisations has one account id and two member ids. Each organisation gets its
own member events, carrying that same `user_id`. Member events go out only for someone who has
accepted an invite, and accepting links the account, so `user_id` is set in practice. A `null` means the member has no linked account (a damaged or very
old row): identify them by `member_id` and don't treat `null` as a person.

## Outbound: entitlement check

Before an app is installed, and before a launch link into an installed app is signed, the core asks
whether the organisation may use that app. It asks about every app, flagged or not, and refuses on a
no whatever the app's flag says.

```
GET <BILLING_SERVICE_ENTITLEMENTS_URL>?org=<organisation public id>&app=<app slug>
```

| Header                    | Value                                                  |
|---------------------------|--------------------------------------------------------|
| `X-Billing-Organization`  | the organisation's public id                           |
| `X-Billing-Timestamp`     | Unix time in seconds when this request was signed      |
| `X-Billing-Signature`     | `sha256=<hex>`                                         |

The check is authenticated with the signing secret rather than the service token: the secret never
goes over the wire, and the token stays a credential for calls coming in only. There is no body, so
the signature covers the two query values instead, joined by a newline, after URL-decoding them:

`hex = HMAC-SHA256(BILLING_SERVICE_SIGNING_SECRET, "<X-Billing-Timestamp>.<org>\n<app>")`

Verify it as for events: constant-time comparison, and reject timestamps too far from your clock.

Answer `200` with a boolean:

```json
{ "allowed": true }
```

Answer within 3 seconds; the person is waiting. Redirects are not followed. Anything other than a
`200` with a boolean `allowed` counts as no answer, so don't use a `403` or `404` to mean no.

- A `false` refuses with `403` and `{ "errors": [{ "type": "APP_NOT_ENTITLED", "statusCode": 403,
  "message": "...", "payload": { "app": "<app slug>" } }] }`. The check runs last on install, after
  the app is found to be published and not already installed.
- Answers, yes and no alike, are cached for 60 seconds per organisation and app, in each server
  process. Setting an organisation's plan record clears its answers in every process (over Redis),
  so a change made through the plan record reaches the core at once; any other change can take up
  to 60 seconds.
- When the service can't answer, the core uses the last answer it has, for up to 24 hours. That
  answer stays in memory only, so it is lost on restart. The failure isn't cached: the next check
  asks again, and waits up to the 3 seconds again.
- With no answer, or only one older than 24 hours, an app with `requires_entitlement` set is
  refused and any other is allowed. The flag is a listing field, `requires_entitlement`, set in the
  app list or a `marketplace:apps:import` manifest (see `Marketplace/appList/APP_LIST.md`). It
  defaults to on, so clear it on free listings.
- An installation's own API key is checked the same way on every request it makes, and webhook
  events aren't sent to an installation whose organisation may not use the app.

## Outbound: signed launch

When the API refuses with `PLAN_LIMIT_REACHED`, `FEATURE_NOT_IN_PLAN` or `APP_NOT_ENTITLED`, the
webapp shows a message and, if a launch is available, a button that opens the billing service. The
core has no billing screens. `GET /organization/current` says which with
`billing_launch_available`.

`POST /api/billing/launch` is for a person's own session; an API key gets `403`. It takes the usual
`organization-id` header and answers `200 { url, expires_at }`, or `404` when launches aren't
available. The browser then goes to `url`, which is `BILLING_SERVICE_LAUNCH_URL` with these query
parameters added (any others in the configured URL are kept):

| Parameter | Value                                                                  |
|-----------|------------------------------------------------------------------------|
| `org`     | the organisation's public id, as in `X-Billing-Organization`           |
| `user`    | the user's account id, the same as `user_id` in events, as a string    |
| `exp`     | Unix time in seconds when the launch stops being valid, 120 seconds on |
| `sig`     | the signature, lowercase hex                                           |

`sig = hex(HMAC-SHA256(BILLING_LAUNCH_SECRET, "<org>\n<user>\n<exp>"))`, over the parameter values
after URL-decoding. None of the values can hold a newline.

Verify it in constant time, reject a launch once `exp` has passed, then start your own session. The
link can be used more than once until it expires, so make it single-use on your side if that
matters. The secret is separate because app launches sign the same shape with
`MARKETPLACE_LAUNCH_SECRET`; if the two are equal the core ignores `BILLING_LAUNCH_SECRET`, logs a
warning at start-up and treats launches as unavailable.

## Outbound: signed app launch

`POST /marketplace/installations/:id/launch` answers `200 { url, expires_at }`, and the browser then
goes to `url`: the app's `launch_url` with these query parameters added (any others in it are kept,
except that a parameter of the same name is replaced). It's open to a person's session and to a
personal API key holding `apps:launch`, which acts as the person who made it, and never to an app's
own key.

| Parameter | Value                                                                  |
|-----------|------------------------------------------------------------------------|
| `org`     | the organisation's public id                                           |
| `inst`    | the installation id                                                    |
| `exp`     | Unix time in seconds when the launch stops being valid, 120 seconds on |
| `uid`     | the user's account id as a string, the same as `user_id` in events. Only on a listing with `launch_includes_user` |
| `manage`  | `"1"` if the person launching may manage this organisation's apps, `"0"` if not. Only on a listing with `launch_includes_manage` |
| `app`     | the listing's slug: the app the launch is for                          |
| `sig`     | the signature, lowercase hex                                           |

The signature covers different fields depending on the listing, over the parameter values after
URL-decoding. None of the values can hold a newline.

| `launch_includes_user` | `launch_includes_manage` | `sig`                                                               |
|------------------------|--------------------------|---------------------------------------------------------------------|
| off (the default)      | off (the default)        | `hex(HMAC-SHA256(MARKETPLACE_LAUNCH_SECRET, "<org>\n<inst>\n<exp>\n<app>"))` |
| on                     | off                      | `hex(HMAC-SHA256(MARKETPLACE_LAUNCH_SECRET, "<org>\n<inst>\n<exp>\n<uid>\n<app>"))` |
| off                    | on                       | `hex(HMAC-SHA256(MARKETPLACE_LAUNCH_SECRET, "<org>\n<inst>\n<exp>\n<manage>\n<app>"))` |
| on                     | on                       | `hex(HMAC-SHA256(MARKETPLACE_LAUNCH_SECRET, "<org>\n<inst>\n<exp>\n<uid>\n<manage>\n<app>"))` |

`uid` always comes before `manage`, and `app` always comes last.

Every app shares `MARKETPLACE_LAUNCH_SECRET`, so `app` is what stops a link signed for one app being
replayed into another. Refuse a launch whose `app` is missing or isn't your own slug, before
anything else.

Because `uid` is signed when present, it can't be added to a link or stripped from one without
breaking the signature. Take `uid` from a link only after verifying the form that includes it, and
never trust one on a link that verified in the shorter form. Verify in constant time and reject a
launch once `exp` has passed.

`manage` is signed the same way, so it can't be added, stripped or flipped from `0` to `1`. It is
`1` exactly when the person holds `Preferences` `Mutate` in this organisation, decided by the same
role check as removing the app's installation (`DELETE /marketplace/installations/:id`): the
predefined `admin` role always has it, and a role made of the accountant permissions above does
not. A personal API key reports the person who made it. Use it to gate anything as drastic as
removing the app, such as deleting the app's own data for the company. **Treat a launch without
`manage` as not able to manage**: an app must never read a missing `manage` as `1`, whether the
listing has the flag off or the link verified in a form without it. It is decided when the launch
is signed, so an app that keeps a session open longer than that should launch again before an
action it gates, rather than rely on a value from hours before.

Both flags are listing fields, `launch_includes_user` and `launch_includes_manage`, set in the app
list or a `marketplace:apps:import` manifest (see `Marketplace/appList/APP_LIST.md`), and both are
off by default. Turn one on only once the app verifies the longer form: an app that checks only the
shorter one refuses the link. To move an app over safely, have it accept every form first (with and
without `uid`, with and without `manage`), treating a form without `manage` as not able to manage;
then set the flag.

## Extending

New billing-service routes go on a controller with `@PublicRoute()` and
`@UseGuards(BillingServiceTokenGuard)` under the same path prefix (`BillingServiceAccountTokenGuard`
for a route that spans organisations), and that controller is listed in
`SCOPE_EXEMPT_CONTROLLERS` (`Auth/scopes/ScopeCoverage.spec.ts`). New events go through
`DispatchBillingEventService.dispatch(type, organizationId, data)` with a name added to
`BILLING_EVENTS`, and get a row in the table above.
