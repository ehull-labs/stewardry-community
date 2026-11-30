# Proxmox LXC Deployment

Notes for self-hosting this fork in a Docker stack inside an unprivileged
Proxmox LXC container. Site-specific values (hostnames, addresses, container
IDs) are deliberately not recorded here — keep them in a
`docs/deployment/*.local.md`, which is gitignored.

## Container Shape

- Docker runs inside an **unprivileged** LXC using `fuse-overlayfs`
- Source tree checked out on the container, e.g. `/opt/bigcapital-uk/source`
- Compose file: `docker-compose.prod.yml`
- Environment file: `.env` beside the compose file, readable by root only

The stack runs Envoy (proxy), the webapp, the server, MariaDB, Redis and
Gotenberg.

The `.env` file holds database and service credentials and must never be
committed.

## Never Transfer This Repo From macOS With rsync

`packages/server/src/modules` contains **two directories that differ only by
case**: `EE/` (AuditLogs, EE.module.ts) and `ee/` (Workspaces). Git records both.

macOS filesystems are case-insensitive, so a macOS checkout collapses them into
a single directory. `rsync`-ing that tree to Linux produces one merged `EE/`,
and the build then dies with:

```
src/modules/App/App.module.ts:84:34 - error TS2307:
Cannot find module '../ee/Workspaces/Workspaces.module'
```

Transfer the repository with **git** (clone, fetch, or `git bundle`), never with
`rsync` from a Mac. `git bundle` works without a shared remote:

```bash
# on the Mac
git bundle create /tmp/branch.bundle develop..my-branch
scp /tmp/branch.bundle root@<container-host>:/opt/bigcapital-uk/

# on the container
cd /opt/bigcapital-uk/source
git fetch /opt/bigcapital-uk/branch.bundle my-branch:my-branch
git checkout my-branch
```

Verify after any transfer, both must be listed:

```bash
ls -d packages/server/src/modules/EE packages/server/src/modules/ee
```

Worth fixing at source one day by normalising to a single casing; until then this
is a permanent hazard for anyone working on macOS or Windows.

## Build And Deploy

The server, webapp and migration images are **built from the source tree**, not
pulled: `bigcapitalhq/*` on Docker Hub is upstream's code and contains nothing
from this fork.

```bash
cd /opt/bigcapital-uk/source

# Pin the images to the commit being deployed.
export IMAGE_TAG=$(git rev-parse --short HEAD)
export GIT_COMMIT=$(git rev-parse HEAD)

# Only third-party images are pulled.
docker-compose -f docker-compose.prod.yml --env-file .env pull proxy gotenberg

# Build order matters: the migration image is FROM the server image.
docker-compose -f docker-compose.prod.yml --env-file .env build mysql redis server webapp
docker-compose -f docker-compose.prod.yml --env-file .env build database_migration

docker-compose -f docker-compose.prod.yml --env-file .env up -d mysql redis gotenberg
docker-compose -f docker-compose.prod.yml --env-file .env run --rm database_migration
docker-compose -f docker-compose.prod.yml --env-file .env up -d server webapp proxy
docker-compose -f docker-compose.prod.yml --env-file .env ps
```

`IMAGE_TAG` and `GIT_COMMIT` must be exported (or set in `.env`) for both the
build and the `up`, otherwise compose builds `:local` and then looks for a tag
that was never built.

Verify what is actually running traces back to source:

```bash
docker inspect --format '{{index .Config.Labels "org.opencontainers.image.revision"}}' bigcapital-server
```

## Back Up Before Migrating

Migrations alter existing tables. Take a dump of the system database first; it
is the only cheap way back.

```bash
cd /opt/bigcapital-uk/source
set -a; . ./.env; set +a
docker exec bigcapital-mysql sh -c \
  "exec mysqldump -uroot -p\"$DB_ROOT_PASSWORD\" --databases $SYSTEM_DB_NAME" \
  > /root/backups/system-$(date +%Y%m%d-%H%M%S).sql
```

### Duplicate Accounts

The migration that makes account emails unique stops, changing nothing, if an
email is held by more than one account. It lists them and never merges anything
itself. Before deploying it, run these from the server image:

```bash
node dist/cli.js users:duplicates                                  # reads only
node dist/cli.js users:merge-duplicate --email <email> --keep <id> # one email at a time
```

The merge moves memberships, invites, API keys and history onto the kept account
and removes the others, along with their password and second factors. Archived
organisations must be restored first. If a merge fails part way, fix the cause
and run the same command again.

## Staging Stack

A staging stack can run beside production on the same host. Container names,
volume names and proxy ports are parameterised so the two cannot collide, and
staging never touches the production MySQL volume.

```bash
cd /opt/bigcapital-uk/staging
docker-compose -p bigcapital-stg -f docker-compose.prod.yml --env-file .env.staging build server webapp
docker-compose -p bigcapital-stg -f docker-compose.prod.yml --env-file .env.staging build database_migration
docker-compose -p bigcapital-stg -f docker-compose.prod.yml --env-file .env.staging up -d mysql redis gotenberg
docker-compose -p bigcapital-stg -f docker-compose.prod.yml --env-file .env.staging run --rm database_migration
docker-compose -p bigcapital-stg -f docker-compose.prod.yml --env-file .env.staging up -d server webapp proxy
```

`.env.staging` must set `CONTAINER_PREFIX`, `VOLUME_PREFIX`, and a
`PUBLIC_PROXY_PORT` / `PUBLIC_PROXY_SSL_PORT` that production is not using.

## Operations

```bash
cd /opt/bigcapital-uk/source
docker-compose -f docker-compose.prod.yml --env-file .env ps
docker-compose -f docker-compose.prod.yml --env-file .env logs --tail=120 server proxy webapp
```

## Bounced Recurring Invoice Emails (Postmark)

When mail goes out through Postmark's SMTP, a recurring invoice's email
carries Postmark metadata naming its organisation and invoice. Postmark's
bounce webhook sends that back, and a hard bounce marks the occurrence failed,
pauses the recurring invoice and emails the owner (#102). To switch it on:

1. Pick a long random token and set `POSTMARK_WEBHOOK_TOKEN` in `.env`, then
   recreate the server container.
2. In Postmark, under the outbound message stream's webhooks, add a Bounce
   webhook to `https://postmark:<token>@app.stewardry.co.uk/api/webhooks/postmark/bounce`,
   with "Include message content" off.

With no token set the endpoint refuses every request, which is right for
any install not sending through Postmark: there, a bounced email is
not detected.

## AGPLv3

Bigcapital is licensed under the GNU Affero General Public License v3. Because
users interact with this software over a network, any modifications running on
a publicly reachable deployment must be offered to those users as source. Keep
the licence notices intact and publish the source matching the deployed version.
