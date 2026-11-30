# Upstream Bigcapital

Stewardry is a fork of [Bigcapital](https://github.com/bigcapitalhq/bigcapital), and upstream is
very active (about 300 merged pull requests between August and November 2026). Read this before
planning a feature, and before taking any change from upstream.

## Before building a feature

Run `scripts/upstream-check.sh <keyword> [<keyword> ...]` with the feature's likely names (for
example `recurring`, `reconcil`, `budget`). It lists upstream's matching commits, merged and open
pull requests, and module paths.

- **Upstream has it, or has a PR open:** read their version first. Take it, or record in an ADR
  why Stewardry needs its own (UK rules, a different domain model).
- **Upstream has nothing:** build it, and say so in the issue so the check is visible.

## Where we have our own implementation

Upstream built these too, but Stewardry keeps its own; the reasons are recorded in an internal
decision record.

**Skip by area.** The designs differ, so upstream changes here are not ported. Still read each
PR's title in case it fixes a bug in code we share.

| Area | Upstream | Stewardry |
|---|---|---|
| Recurring invoices | #1621, Nov 2026 | `modules/RecurringInvoices`, with bounce handling |
| Two-factor sign-in and passkeys | #1565, open #1771 | passkeys and authenticator 2FA |
| Home dashboard | open #1669, #1671 | dashboard summary endpoint (revisit if upstream merges one) |

**Track per PR.** The designs are close, so review each upstream PR here and port the ones that
fit, with the trailer.

| Area | Upstream | Stewardry |
|---|---|---|
| Cash and accrual reporting | #1523–#1542, Oct 2026 | ledger entries recorded on both bases |
| Free-text lines on documents | #1697 ("itemless lines") | free-text lines on sales documents, booked to a default account |

Both sides added `accounts_transactions.basis` in different migrations. Leave upstream's
migration (20261018120000) out of any cash-basis port.

## Taking changes from upstream

- **Take bug fixes, not features.** Pick individual fixes that touch code we share, and end each
  ported commit with the trailer from [ADR-0002](../adr/0002-upstream-fixes-taken-selectively-with-a-trailer.md):
  `Upstream: bigcapitalhq/bigcapital#<PR>`.
- **Fetch into a separate ref,** never into our branches: the merge base is from 2021, so a
  merge or rebase is not possible. `scripts/upstream-check.sh` already fetches
  `refs/upstream/develop`.
- **Cherry-pick, then adapt:** wording to British English and the Stewardry name
  (see `CODING_STANDARDS.md`), and the tests to our fixtures.
- **Check the licence of `EE` code.** Upstream keeps some modules under
  `packages/server/src/modules/EE` and `packages/webapp/src/ee` (audit logs, batches, landed costs,
  recurring journals). Check that folder's licence terms before copying from it.
- The last selective sync was on 7 September 2026. Update this line after each one.
