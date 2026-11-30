# Upstream Bigcapital fixes are ported selectively, each marked with an Upstream trailer

Stewardry takes changes from upstream Bigcapital one at a time, as ported
commits, rather than merging upstream branches. Every ported commit keeps the
upstream subject and ends with a trailer naming the source:

    Upstream: bigcapitalhq/bigcapital#<PR>

A gap check against a new upstream release then matches by PR number
(`git log --grep "Upstream: bigcapitalhq/bigcapital#"`), not by commit title.

Stewardry has diverged too far to merge: its own two-factor sign-in, webhooks,
billing, marketplace, email design and UK VAT work touch the same files
upstream is refactoring (TypeScript conversions, ramda to fp-ts), so a merge
would be a large conflict resolution each release and would pull in features we
do not want (ClickHouse analytics, Bigcapital Cloud billing, US-only Plaid).

## Considered options

- **Merge upstream each release.** Rejected: conflicts across hundreds of
  files, and it imports features we deliberately left out.
- **Port selectively, matched by title.** Rejected: the November 2026 gap check
  could not find any of the 204 upstream PRs after the September sync by title,
  because ported or independently fixed work reads differently, so every PR had
  to be checked by hand.

## Consequences

- Each upstream release needs a deliberate review; nothing arrives on its own.
- Fixes we make ourselves for a bug upstream also fixed carry the trailer too,
  so the next check knows the PR is covered.
