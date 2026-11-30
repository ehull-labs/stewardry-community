#!/usr/bin/env sh
# ESLint over the files changed since a base ref, package by package.
#
# The full lint baselines are not clean yet (see CLAUDE.md, "Checks"), so CI
# gates on what a change touches: green on the legacy baseline, red on a new
# lint error. Locally: `pnpm run lint:changed [base-ref]` (default origin/develop).
set -eu

if [ -n "${CI_MERGE_REQUEST_DIFF_BASE_SHA:-}" ]; then
  base="$CI_MERGE_REQUEST_DIFF_BASE_SHA"
else
  ref="${1:-origin/develop}"
  git fetch -q origin "${ref#origin/}" 2>/dev/null || true
  base=$(git merge-base "$ref" HEAD)
fi

status=0

lint_package() {
  pkg_dir="$1"
  shift
  files=$(git diff --name-only --diff-filter=ACMR "$base" HEAD -- "$@" | sed "s#^$pkg_dir/##")
  if [ -z "$files" ]; then
    echo "lint-changed: nothing changed in $pkg_dir"
    return 0
  fi
  echo "lint-changed: $pkg_dir"
  # shellcheck disable=SC2086
  (cd "$pkg_dir" && pnpm run --silent lint:files $files) || status=1
}

lint_package packages/webapp \
  'packages/webapp/src/*.ts' 'packages/webapp/src/*.tsx' \
  'packages/webapp/src/*.js' 'packages/webapp/src/*.jsx'
lint_package packages/server 'packages/server/src/*.ts'

exit $status
