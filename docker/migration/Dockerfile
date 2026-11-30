# Runs the system and tenant migrations, then exits.
#
# The base image is passed in by docker-compose as the server image built from
# THIS source tree. It previously hardcoded `bigcapitalhq/server:latest`, which
# meant migrations were read out of upstream's published image and any migration
# added under packages/server/src/database was silently never applied.
ARG SERVER_IMAGE=stewardry/server:local
FROM ${SERVER_IMAGE} AS build

ARG DB_HOST= \
  DB_USER= \
  DB_PASSWORD= \
  DB_CHARSET= \
  # System database.
  SYSTEM_DB_NAME= \
  SYSTEM_DB_PASSWORD= \
  SYSTEM_DB_USER= \
  SYSTEM_DB_HOST= \
  SYSTEM_DB_CHARSET=

ENV DB_HOST=$DB_HOST \
  DB_USER=$DB_USER \
  DB_PASSWORD=$DB_PASSWORD \
  DB_CHARSET=$DB_CHARSET \
  # System database.
  SYSTEM_DB_HOST=$SYSTEM_DB_HOST \
  SYSTEM_DB_USER=$SYSTEM_DB_USER \
  SYSTEM_DB_PASSWORD=$SYSTEM_DB_PASSWORD \
  SYSTEM_DB_NAME=$SYSTEM_DB_NAME \
  SYSTEM_DB_CHARSET=$SYSTEM_DB_CHARSET

USER root

# Change working dir to the server package. The system migration directory is
# resolved relative to the working directory (./src/database/system/migrations),
# so this must stay as-is.
WORKDIR /app/packages/server

# Wait for MySQL to accept connections, then migrate. This replaces a
# `git clone` of an external wait-for-it repository that ran on every image
# build: an unpinned third-party dependency fetched over the network, in the
# path that mutates the production database. `nc` ships with the busybox in
# the node:alpine base image.
ENV MIGRATION_DB_WAIT_TIMEOUT=120

CMD sh -c '\
  waited=0; \
  until nc -z "$DB_HOST" 3306; do \
    if [ "$waited" -ge "$MIGRATION_DB_WAIT_TIMEOUT" ]; then \
      echo "Timed out after ${MIGRATION_DB_WAIT_TIMEOUT}s waiting for $DB_HOST:3306" >&2; \
      exit 1; \
    fi; \
    echo "Waiting for $DB_HOST:3306 ..."; \
    sleep 2; \
    waited=$((waited + 2)); \
  done; \
  echo "Database is up, running migrations."; \
  node dist/cli.js system:migrate:latest && node dist/cli.js tenants:migrate:latest'
