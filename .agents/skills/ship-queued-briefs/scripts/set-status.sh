#!/usr/bin/env bash
# Set a Brief's status in the laboratory vault, stamp updatedAt and updatedBy
# (owner= in SETTINGS.conf), and record the pushed sha for done or partial.
# Exits 3 when the vault cannot be reached.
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

lab property:set path="$note" name=status value="$state" >/dev/null
lab property:set path="$note" name=updatedAt value="$(now)" >/dev/null
lab property:set path="$note" name=updatedBy value="$owner" >/dev/null
[ -z "$sha" ] || lab property:set path="$note" name=sha value="$sha" >/dev/null

[ "$(props "$note" | jq -r '.status')" = "$state" ] || die "status did not change to $state: $note"
echo "$state $note"
