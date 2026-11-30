#!/usr/bin/env bash
# Usage: scripts/upstream-check.sh <keyword> [<keyword> ...]
#
# Shows what upstream Bigcapital already has for a feature, before we build it:
#   1. upstream commits and merged pull requests whose message matches a keyword,
#   2. upstream server and webapp paths whose name matches a keyword,
#   3. upstream's open pull requests whose title matches a keyword.
# Keywords are case-insensitive extended regexes, matched as alternatives.
#
# Fetches upstream into refs/upstream/* (never into our branches). Section 3
# needs network access to api.github.com; it is skipped when that fails.
# See docs/development/upstream.md.
set -euo pipefail

if [ "$#" -eq 0 ]; then
  echo "Usage: $0 <keyword> [<keyword> ...]   e.g. $0 recurring 'bank.?rec'" >&2
  exit 2
fi

UPSTREAM_URL="${UPSTREAM_URL:-https://github.com/bigcapitalhq/bigcapital}"
UPSTREAM_REPO="${UPSTREAM_URL#https://github.com/}"
PATTERN=$(IFS='|'; echo "$*")

cd "$(git rev-parse --show-toplevel)"
git fetch --quiet --no-tags "$UPSTREAM_URL" '+refs/heads/develop:refs/upstream/develop'
echo "upstream develop: $(git log -1 --format='%h %cs' refs/upstream/develop)"

echo
echo "== Upstream commits and merged PRs matching /$PATTERN/"
# Merge commits carry the PR number in the subject and its title in the body.
git log refs/upstream/develop --format='%cs %s | %b' -i -E --grep="$PATTERN" |
  tr -s '\n' ' ' | sed 's/ \([0-9]\{4\}-[0-9]\{2\}-[0-9]\{2\}\) /\n\1 /g' |
  sed -E 's/Merge pull request (#[0-9]+) from [^ ]+/\1/; s/ \| *$//' | cut -c1-160 | head -40
echo

echo "== Upstream server and webapp paths matching /$PATTERN/"
git ls-tree -r --name-only refs/upstream/develop -- packages/server/src packages/webapp/src |
  grep -i -E "$PATTERN" | sed -E 's#/[^/]+$##' | sort -u | head -30
echo

echo "== Upstream open PRs matching /$PATTERN/"
if prs=$(curl -fsS --max-time 20 \
  "https://api.github.com/repos/$UPSTREAM_REPO/pulls?state=open&per_page=100" 2>/dev/null); then
  printf '%s' "$prs" |
    jq -r '.[] | "\(.updated_at[0:10]) #\(.number) \(.title)"' |
    grep -i -E "$PATTERN" || echo "(none)"
else
  echo "(skipped: api.github.com unreachable)"
fi
