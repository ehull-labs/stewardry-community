#!/usr/bin/env bash
# MariaDB and Redis for the server_e2e CI job, run as the job's own user.
#
# The test runner is an unprivileged shell executor: no Docker (so no
# `services:`), no sudo. A MariaDB and Redis installed on the runner are used
# as they are. Otherwise Debian's packages are fetched with `apt-get download`
# through the runner's own apt sources (apt checks them against the signed
# repository indexes) and unpacked, not installed, into the cache directory.
# Either way both start on free loopback ports with a throwaway data directory.
#
# CI uses Debian's MariaDB 10.11 / Redis 7.0 while production runs 10.2 / 6.2;
# installing mariadb-server and redis-server on the runner makes the job use those with no download.
#
#   scripts/ci-e2e-services.sh start   # then: . "$CI_E2E_RUN_DIR/env"
#   scripts/ci-e2e-services.sh stop
#
# CI_E2E_CACHE_DIR holds the unpacked packages (the job caches it) and
# CI_E2E_RUN_DIR the data, logs and the env file with the ports.
set -euo pipefail

CACHE_DIR="${CI_E2E_CACHE_DIR:-$PWD/.ci-e2e-services}"
RUN_DIR="${CI_E2E_RUN_DIR:-$PWD/.ci-e2e-run}"

DB_USER=bigcapital
DB_PASSWORD=bigcapital
SYSTEM_DB_NAME=bigcapital_system

log() { echo "[e2e-services] $*"; }

# The first of <names…> found on PATH or in the system binary directories.
find_system() {
  local name dir
  for name in "$@"; do
    command -v "$name" 2>/dev/null && return
    for dir in /usr/sbin /usr/bin /sbin; do
      [ -x "$dir/$name" ] && { echo "$dir/$name"; return; }
    done
  done
  return 1
}

installed() {
  dpkg-query -W -f='${Status}' "$1" 2>/dev/null | grep -q 'ok installed'
}

# Unpacks mariadb-server, mariadb-client, redis-server and the libraries they
# need that the runner lacks into $CACHE_DIR/<versions>, once per version.
fetch_packages() {
  local mariadb_version redis_version
  mariadb_version=$(apt-cache policy mariadb-server | awk '/Candidate:/ {print $2}')
  redis_version=$(apt-cache policy redis-server | awk '/Candidate:/ {print $2}')
  if [ -z "$mariadb_version" ] || [ "$mariadb_version" = "(none)" ] ||
    [ -z "$redis_version" ] || [ "$redis_version" = "(none)" ]; then
    log "apt knows no mariadb-server or redis-server candidate"
    return 1
  fi
  PREFIX="$CACHE_DIR/debian-mariadb-${mariadb_version//[:~+]/_}-redis-${redis_version//[:~+]/_}"
  if [ -f "$PREFIX/.complete" ]; then
    log "using cached packages in $PREFIX"
    return
  fi

  log "downloading Debian's mariadb-server $mariadb_version and redis-server $redis_version"
  # The dependency closure, minus what the runner already has. Only the
  # servers, clients and shared libraries are needed to run them unpacked:
  # Perl helpers, installers and libelogind0 (an alternative to libsystemd0
  # that would shadow the system's) are left out.
  local packages
  packages=$(apt-cache depends --recurse --no-recommends --no-suggests --no-conflicts \
    --no-breaks --no-replaces --no-enhances mariadb-server mariadb-client redis-server |
    grep -v '^ \|<' | sort -u |
    grep -E '^(lib.*|mariadb-.*|mysql-common|redis-.*)$' |
    grep -vE -- '-perl$|^libelogind0$|^libdebian-installer' |
    while read -r p; do installed "$p" || echo "$p"; done)

  rm -rf "$CACHE_DIR"/debian-* && mkdir -p "$PREFIX/debs"
  # shellcheck disable=SC2086
  (cd "$PREFIX/debs" && apt-get download $packages)
  local deb
  for deb in "$PREFIX"/debs/*.deb; do
    dpkg-deb -x "$deb" "$PREFIX"
  done
  rm -rf "$PREFIX/debs"
  touch "$PREFIX/.complete"
}

free_port() {
  node -e 'const s=require("net").createServer().listen(0,"127.0.0.1",()=>{console.log(s.address().port);s.close()})'
}

wait_for() { # <name> <command…>
  local name="$1" i
  shift
  for i in $(seq 1 60); do
    "$@" >/dev/null 2>&1 && { log "$name is up"; return; }
    sleep 1
  done
  log "$name did not start"
  return 1
}

start() {
  local mariadbd install_db mariadb_admin redis_server redis_cli base
  if mariadbd=$(find_system mariadbd mysqld) && redis_server=$(find_system redis-server); then
    log "using the runner's $mariadbd and $redis_server"
    base=/usr
  else
    fetch_packages
    base="$PREFIX/usr"
    export LD_LIBRARY_PATH="$PREFIX/usr/lib/x86_64-linux-gnu:$PREFIX/lib/x86_64-linux-gnu${LD_LIBRARY_PATH:+:$LD_LIBRARY_PATH}"
    export PATH="$PREFIX/usr/bin:$PREFIX/usr/sbin:$PATH"
    mariadbd="$PREFIX/usr/sbin/mariadbd"
    redis_server="$PREFIX/usr/bin/redis-server"
  fi
  install_db=$(PATH="$base/bin:$PATH" find_system mariadb-install-db mysql_install_db)
  mariadb_admin=$(PATH="$base/bin:$PATH" find_system mariadb-admin mysqladmin)
  redis_cli=$(PATH="$(dirname "$redis_server"):$PATH" find_system redis-cli)

  rm -rf "$RUN_DIR" && mkdir -p "$RUN_DIR/mysql"
  local db_port redis_port
  db_port=$(free_port)
  redis_port=$(free_port)

  # The only option file read, so the runner's /etc/mysql never applies.
  cat >"$RUN_DIR/my.cnf" <<CNF
[mysqld]
basedir = $base
datadir = $RUN_DIR/mysql
plugin-dir = $base/lib/mysql/plugin
lc-messages-dir = $base/share/mariadb
# Three jest workers each hold pools to the organisations their specs built;
# the default 151 runs out once the suite has built over a hundred.
max_connections = 500
CNF
  local server_args=(--defaults-file="$RUN_DIR/my.cnf")

  log "initialising MariaDB with $install_db"
  "$install_db" "${server_args[@]}" --user="$(id -un)" --skip-test-db \
    --auth-root-authentication-method=normal --skip-name-resolve \
    >"$RUN_DIR/install-db.log" 2>&1 || { cat "$RUN_DIR/install-db.log"; return 1; }

  # As docker/mariadb/init.sql: the app user creates a database per tenant.
  cat >"$RUN_DIR/init.sql" <<SQL
CREATE USER IF NOT EXISTS '$DB_USER'@'%' IDENTIFIED BY '$DB_PASSWORD';
CREATE USER IF NOT EXISTS '$DB_USER'@'localhost' IDENTIFIED BY '$DB_PASSWORD';
GRANT ALL PRIVILEGES ON *.* TO '$DB_USER'@'%' WITH GRANT OPTION;
GRANT ALL PRIVILEGES ON *.* TO '$DB_USER'@'localhost' WITH GRANT OPTION;
CREATE DATABASE IF NOT EXISTS $SYSTEM_DB_NAME;
FLUSH PRIVILEGES;
SQL

  log "starting MariaDB on 127.0.0.1:$db_port"
  nohup "$mariadbd" "${server_args[@]}" --bind-address=127.0.0.1 --port="$db_port" \
    --socket="$RUN_DIR/mysql.sock" --pid-file="$RUN_DIR/mysqld.pid" \
    --log-error="$RUN_DIR/mysqld.err" --init-file="$RUN_DIR/init.sql" \
    --skip-name-resolve >/dev/null 2>&1 &

  log "starting Redis on 127.0.0.1:$redis_port"
  "$redis_server" --bind 127.0.0.1 --port "$redis_port" --daemonize yes \
    --pidfile "$RUN_DIR/redis.pid" --logfile "$RUN_DIR/redis.log" \
    --dir "$RUN_DIR" --save '' --appendonly no

  wait_for MariaDB "$mariadb_admin" --no-defaults -h127.0.0.1 -P"$db_port" \
    -u"$DB_USER" -p"$DB_PASSWORD" ping || { cat "$RUN_DIR/mysqld.err"; return 1; }
  wait_for Redis "$redis_cli" -h 127.0.0.1 -p "$redis_port" ping ||
    { cat "$RUN_DIR/redis.log"; return 1; }

  cat >"$RUN_DIR/env" <<ENV
export DB_HOST=127.0.0.1
export DB_PORT=$db_port
export DB_USER=$DB_USER
export DB_PASSWORD=$DB_PASSWORD
export SYSTEM_DB_NAME=$SYSTEM_DB_NAME
export REDIS_HOST=127.0.0.1
export REDIS_PORT=$redis_port
export QUEUE_HOST=127.0.0.1
export QUEUE_PORT=$redis_port
ENV
}

stop() {
  local pid
  for pid in "$RUN_DIR/redis.pid" "$RUN_DIR/mysqld.pid"; do
    [ -f "$pid" ] && kill "$(cat "$pid")" 2>/dev/null || true
  done
}

case "${1:-}" in
  start) start ;;
  stop) stop ;;
  *) echo "usage: $0 start|stop" >&2; exit 2 ;;
esac
