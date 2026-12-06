#!/usr/bin/env bash
# Check that a Spec is ready for Ticket planning and has no Ticket sequence
# yet, then print the destination folder for its Tickets:
# <todos>/YYYY-MM-DD/<slug>, where <todos> sits beside the Spec's specs/
# directory and <slug> is the Spec's file name without .md. Creates nothing.
# Usage: check-source.sh <spec-path>
set -uo pipefail

die() { printf 'check-source: %s\n' "$*" >&2; exit 1; }

spec="${1:-}"
[ -n "$spec" ] || { echo "usage: check-source.sh <spec-path>" >&2; exit 2; }
[ -f "$spec" ] || die "no such spec: $spec"

first="$(sed -n 1p "$spec")"
[ "$first" = "Status: ready_for_planning" ] || die "spec status must be ready_for_planning, not '${first:-empty}': $spec"

case "$spec" in
  */specs/*) prefix="${spec%%specs/*}" ;;
  specs/*) prefix="" ;;
  *) die "spec must live under a specs/ directory: $spec" ;;
esac
todos="${prefix}todos"
slug="$(basename "$spec" .md)"
rel="specs/${spec#*specs/}"

if [ -d "$todos" ]; then
  for existing in "$todos"/*/"$slug"; do
    [ -d "$existing" ] && die "a Ticket sequence already exists: $existing"
  done
  hit="$(grep -rlF --include='*.md' "$rel" "$todos" 2>/dev/null | head -n1)"
  [ -z "$hit" ] || die "a Ticket already names this Spec as its source: $hit"
fi

printf '%s/%s/%s\n' "$todos" "$(date +%F)" "$slug"
