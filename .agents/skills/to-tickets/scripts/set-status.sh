#!/usr/bin/env bash
# Change a Ticket's status by rewriting its first line, and nothing else.
# Allows only the moves the Ticket status rules name:
#   ready_for_agent -> in_progress -> completed -> merged
#   completed -> in_progress             (reopened by a Spec revision)
#   any state but merged, superseded, cancelled -> blocked, failed, superseded, cancelled
#   blocked, failed -> ready_for_agent, in_progress
# Prints "<old> -> <new>". Setting the status it already has changes nothing.
# Usage: set-status.sh <ticket-path> <status>
set -uo pipefail

die() { printf 'set-status: %s\n' "$*" >&2; exit 1; }

file="${1:-}" new="${2:-}"
[ -n "$file" ] && [ -n "$new" ] || { echo "usage: set-status.sh <ticket-path> <status>" >&2; exit 2; }
[ -f "$file" ] || die "no such ticket: $file"
case "$new" in
  ready_for_agent|in_progress|completed|merged|blocked|failed|superseded|cancelled) ;;
  *) die "not a Ticket status: $new" ;;
esac

first="$(sed -n 1p "$file")"
case "$first" in "Status: "*) old="${first#Status: }" ;; *) die "first line is not 'Status: <state>': $file" ;; esac
if [ "$old" = "$new" ]; then
  printf '%s -> %s\n' "$old" "$new"
  exit 0
fi

ok=0
case "$old>$new" in
  "ready_for_agent>in_progress"|"in_progress>completed"|"completed>merged") ok=1 ;;
  "completed>in_progress") ok=1 ;;
  "blocked>ready_for_agent"|"blocked>in_progress"|"failed>ready_for_agent"|"failed>in_progress") ok=1 ;;
esac
case "$new" in
  blocked|failed|superseded|cancelled)
    case "$old" in merged|superseded|cancelled) ;; *) ok=1 ;; esac ;;
esac
[ "$ok" -eq 1 ] || die "a Ticket cannot go from $old to $new: $file"

tmp="$(mktemp "${file}.XXXXXX")" || exit 1
{ echo "Status: $new"; tail -n +2 "$file"; } >"$tmp" && mv "$tmp" "$file" || { rm -f "$tmp"; exit 1; }
printf '%s -> %s\n' "$old" "$new"
