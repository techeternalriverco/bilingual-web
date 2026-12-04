#!/usr/bin/env bash
# Set a Brief's status in the laboratory vault, stamp updatedAt and updatedBy
# (owner= in SETTINGS.conf), and record the pushed sha for done or partial.
# Only a Firstmate's moves are allowed: doing <-> blocked, and doing -> done or
# partial. Setting the status a Brief already has changes nothing. After done or
# partial the run is over, so it also says to run next.sh for the next Brief.
# Exits 3 when the vault is not on disk.
# Usage: set-status.sh <brief> <doing|blocked|partial|done> [sha]
set -euo pipefail
source "$(dirname "$0")/lib.sh"

[ -n "${1:-}" ] && [ -n "${2:-}" ] || die "usage: set-status.sh <brief> <doing|blocked|partial|done> [sha]"
note="$(brief_path "$1")" state="$2" sha="${3:-}"
case "$state" in
  doing|blocked) [ -z "$sha" ] || die "a sha goes only with done or partial" ;;
  done|partial) [ -n "$sha" ] || die "$state needs the pushed sha" ;;
  *) die "bad status: $state" ;;
esac

from="$(props "$note" | jq -r '.status // ""')"
if [ "$from" = "$state" ]; then
  echo "$state $note (unchanged)"
  exit 0
fi
case "$from>$state" in
  "doing>blocked" | "blocked>doing" | "doing>done" | "doing>partial") ;;
  *) die "a Brief cannot go from '${from:-draft}' to '$state': $note" ;;
esac

set_props "$note" status "$state" updatedAt "$(now)" updatedBy "$owner" ${sha:+sha "$sha"}

[ "$(props "$note" | jq -r '.status')" = "$state" ] || die "status did not change to $state: $note"
echo "$state $note"
case "$state" in done | partial) echo "This Brief is delivered. Run next.sh for the next one." ;; esac
