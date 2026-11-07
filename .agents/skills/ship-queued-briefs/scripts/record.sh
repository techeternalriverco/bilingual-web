#!/usr/bin/env bash
# Append a Brief's new state to the queue and, for an outcome the user hears
# about, show a macOS notification (skipped where osascript is missing).
# Usage: record.sh <brief> <started|done|partial|blocked> [sha] [message]
set -euo pipefail
source "$(dirname "$0")/lib.sh"

brief="${1:-}" state="${2:-}" sha="${3:-}" message="${4:-}"
[ -n "$brief" ] && [ -n "$state" ] || die "usage: record.sh <brief> <state> [sha] [message]"
case "$state" in started|done|partial|blocked) ;; *) die "bad state: $state" ;; esac
[ -f "$queue" ] || die "no queue at $queue"

jq -nc --arg ts "$(date -u +%FT%TZ)" --arg brief "$brief" --arg state "$state" --arg sha "$sha" --arg message "$message" \
  '{ts: $ts, brief: $brief, state: $state}
   + (if $sha == "" then {} else {sha: $sha} end)
   + (if $message == "" then {} else {message: $message} end)' >>"$queue"

case "$state" in
  done|partial|blocked)
    osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' \
      "$(basename "$repo"): $state" "$(basename "$brief" .md) ${message}" >/dev/null 2>&1 || true
    ;;
esac
