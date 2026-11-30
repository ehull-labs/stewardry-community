# Stewardry: free, open-source accounting software for UK small businesses

[![Licence: AGPL v3](https://img.shields.io/badge/licence-AGPL--3.0-blue.svg)](LICENSE)
[![Made in the UK](https://img.shields.io/badge/made%20in-the%20UK-012169.svg)](https://stewardry.co.uk)
[![Last commit](https://img.shields.io/github/last-commit/ehull-labs/stewardry-community/develop)](https://github.com/ehull-labs/stewardry-community/commits/develop)
[![GitHub stars](https://img.shields.io/github/stars/ehull-labs/stewardry-community?style=flat)](https://github.com/ehull-labs/stewardry-community/stargazers)
[![Open issues](https://img.shields.io/github/issues/ehull-labs/stewardry-community)](https://github.com/ehull-labs/stewardry-community/issues)
[![Node.js 22](https://img.shields.io/badge/node-22.x-339933?logo=node.js&logoColor=white)](.nvmrc)
[![TypeScript](https://img.shields.io/badge/TypeScript-3178C6?logo=typescript&logoColor=white)](https://www.typescriptlang.org/)
[![Docker Compose](https://img.shields.io/badge/self--host-Docker%20Compose-2496ED?logo=docker&logoColor=white)](#self-hosting)
[![PRs welcome](https://img.shields.io/badge/PRs-welcome-brightgreen.svg)](CONTRIBUTING.md)

**Stewardry is an open-source alternative to Xero, QuickBooks, Sage and FreeAgent, built for UK
sole traders, limited companies, partnerships and LLPs.** It does double-entry bookkeeping,
invoicing, VAT, bank reconciliation and financial reports, and it gives sole traders a
self-employment summary in HMRC's categories. You can run it on your own server for free, or use the
hosted version at [stewardry.co.uk](https://stewardry.co.uk).

**Contents:** [Features](#whats-included-free) · [How it compares](#how-it-compares) ·
[Quick start](#quick-start) · [Self-hosting](#self-hosting) · [API](#api) · [FAQ](#faq) ·
[Contributing](#contributing)

## What's included, free

Everything below is in this repository under the AGPLv3. There's no paid edition of the code and
nothing is held back for a licence key.

### For sole traders

- **Self-employment summary** in the boxes of HMRC's self-employment pages (SA103F), with the short
  or full layout suggested for you. Every figure links to the ledger lines behind it.
- **Use of home** claims, reported in the premises costs box.
- **Mileage** at HMRC's approved mileage allowance rates. The rate drops after 10,000 business miles
  in a tax year, and a journey that crosses that point is split across both rates.
- **Business-use percentages and disallowable costs** on any account, so private use stays out of
  your allowable expenses.
- **UK tax years** worked out on calendar dates (6 April to 5 April).

### For limited companies, partnerships and LLPs

- **A chart of accounts set up for your business type:** sole trader, limited company, partnership
  or LLP. An LLP gets members' capital, drawings and loan accounts.
- **Companies House lookup** to confirm your company's registered details.
- **UK VAT rates** set up for you, a **VAT return report** with the nine boxes, and a dashboard card
  that follows your VAT quarters.
- **Cash or accruals basis**, chosen by business type.

### For every business

- **Sales:** invoices, quotes, receipts, credit notes, recurring invoices, overdue reminders and
  online payment links (Stripe).
- **Purchases:** bills, expenses, supplier credits and bill payments.
- **Banking:** import statements (CSV, Excel or OFX), bank rules, transaction matching and
  reconciliation. Optional bank feeds through Plaid, using your own Plaid keys.
- **Reports:** profit and loss, balance sheet, cash flow, trial balance, general ledger, journal,
  aged debtors and aged creditors.
- **Stock:** items, inventory tracking, adjustments, warehouses and transfers.
- **Multi-currency** with exchange rates, plus branches.
- **Control:** user roles, an audit log and transaction locking for closed periods.
- **Bring your data:** CSV or Excel import for customers, suppliers, items, accounts, invoices,
  bills, expenses, journals and bank transactions.

## How it compares

|                           | Stewardry                | Xero, QuickBooks, Sage, FreeAgent |
| ------------------------- | ------------------------ | --------------------------------- |
| Source code               | Open source (AGPLv3)     | Closed                            |
| Run it on your own server | Yes, with Docker Compose | No                                |
| Your data                 | In your own database     | On the vendor's servers           |
| Hosted option             | Yes, at stewardry.co.uk  | Yes                               |
| Price of the software     | Free                     | Monthly subscription              |

Stewardry does not submit returns to HMRC. The VAT return report and the self-employment summary
give you the figures; you file them yourself or through your accountant.

## Quick start

You need Node.js 22 (`.nvmrc` pins 22.23.5), pnpm 9 and Docker.

```bash
nvm use
cp .env.example .env
docker compose up -d           # MariaDB on :3306, Redis on :6379, Gotenberg (PDFs) on :9000

pnpm install
pnpm run build:shared
pnpm run build:server
pnpm run system:migrate:latest

pnpm run server:start          # API on http://localhost:3000
pnpm run dev:webapp            # app on http://localhost:4000, proxies /api to :3000
```

Open <http://localhost:4000> and sign up. Each organisation gets its own database when it is created,
so the database user in `.env` needs permission to create databases.

## Self-hosting

`docker-compose.prod.yml` builds the server, webapp and migration images from this source tree and
runs them behind an Envoy proxy, with MariaDB, Redis and Gotenberg. Copy `.env.example` to `.env`,
set real secrets, then:

```bash
docker compose -f docker-compose.prod.yml up -d --build
```

[docs/deployment/proxmox-lxc.md](docs/deployment/proxmox-lxc.md) covers running it inside a Proxmox
LXC container. If you run a modified copy as a network service, the AGPL asks you to offer your
users its source: point `SOURCE_CODE_URL` in `packages/webapp/src/constants/index.tsx` at your
repository.

## API

Everything the app does goes through a REST API, so other systems can keep their books in
Stewardry: post invoices and payments, read balances and reports, and react to webhooks.

- **Reference:** [`shared/sdk-ts/openapi.json`](shared/sdk-ts/openapi.json) is the full OpenAPI 3
  spec. A running server also serves it at `/swagger`.
- **Postman, Insomnia or Bruno:** import `openapi.json` directly.
- **Authentication:** create a scoped API key under Preferences → API keys and send it as
  `Authorization: Bearer <key>`.
- **TypeScript:** `@bigcapital/sdk-ts` has typed fetchers generated from the same spec.

## FAQ

**Is there a free, open-source alternative to Xero in the UK?**
Yes. Stewardry is free and open source under the AGPLv3, and it's built around UK businesses: VAT,
Companies House, HMRC self-employment categories and UK tax years.

**Can sole traders use it?**
Yes. Choose "sole trader" during setup and you get a chart of accounts with HMRC tax categories, the
self-employment summary, mileage and use-of-home claims.

**Does it file to HMRC or do Making Tax Digital submissions?**
No. Stewardry keeps your records and works out the figures, but it doesn't submit anything to HMRC.

**Can I move my data from Xero or QuickBooks?**
You can import customers, suppliers, items, your chart of accounts, invoices, bills and bank
transactions from CSV or Excel. Export them from your current software first.

**Is the hosted version the same code?**
Yes. The hosted service runs this code, and the "Source code" link in the app points here.

## Contributing

Bug reports and pull requests are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md), and please open
issues in this repository rather than upstream's tracker.

## About this fork

Stewardry is an independent fork of [Bigcapital](https://github.com/bigcapitalhq/bigcapital),
maintained by eHull Labs. It is not affiliated with, endorsed by or supported by Bigcapital or its
authors. The internal package names (`@bigcapital/*`) are kept from upstream to make its changes
easier to follow. Like upstream, Stewardry is licensed under the AGPLv3; see [LICENSE](LICENSE).

Thanks to Ahmed Bouhuolia and the
[Bigcapital contributors](https://github.com/bigcapitalhq/bigcapital/graphs/contributors), whose work
this builds on.

<sub>Xero, QuickBooks, Sage and FreeAgent are trademarks of their respective owners. Stewardry is not
affiliated with them; they're named only to describe what Stewardry is an alternative to.</sub>
