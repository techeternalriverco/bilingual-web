#!/usr/bin/env bash
# Change a Spec's status by rewriting its first line, and nothing else.
# Allows only the moves the Spec status rules name:
#   ready_for_planning -> planned -> implementing -> completed -> merged
#   completed -> implementing            (reopened by a Spec revision)
#   any state but merged, superseded, cancelled -> blocked, superseded, cancelled
#   blocked -> ready_for_planning, planned, implementing
# Prints "<old> -> <new>". Setting the status it already has changes nothing.
# Usage: set-status.sh <spec-path> <status>
set -uo pipefail

die() { printf 'set-status: %s\n' "$*" >&2; exit 1; }

file="${1:-}" new="${2:-}"
[ -n "$file" ] && [ -n "$new" ] || { echo "usage: set-status.sh <spec-path> <status>" >&2; exit 2; }
[ -f "$file" ] || die "no such spec: $file"
case "$new" in
  ready_for_planning|planned|implementing|completed|merged|blocked|superseded|cancelled) ;;
  *) die "not a Spec status: $new" ;;
esac

first="$(sed -n 1p "$file")"
case "$first" in "Status: "*) old="${first#Status: }" ;; *) die "first line is not 'Status: <state>': $file" ;; esac
if [ "$old" = "$new" ]; then
  printf '%s -> %s\n' "$old" "$new"
  exit 0
fi

ok=0
case "$old>$new" in
  "ready_for_planning>planned"|"planned>implementing"|"implementing>completed"|"completed>merged") ok=1 ;;
  "completed>implementing") ok=1 ;;
  "blocked>ready_for_planning"|"blocked>planned"|"blocked>implementing") ok=1 ;;
esac
case "$new" in
  blocked|superseded|cancelled)
    case "$old" in merged|superseded|cancelled) ;; *) ok=1 ;; esac ;;
esac
[ "$ok" -eq 1 ] || die "a Spec cannot go from $old to $new: $file"

tmp="$(mktemp "${file}.XXXXXX")" || exit 1
{ echo "Status: $new"; tail -n +2 "$file"; } >"$tmp" && mv "$tmp" "$file" || { rm -f "$tmp"; exit 1; }
printf '%s -> %s\n' "$old" "$new"
