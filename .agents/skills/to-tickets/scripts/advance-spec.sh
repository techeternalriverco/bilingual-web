#!/usr/bin/env bash
# Move a Spec from ready_for_planning to planned by rewriting its first line.
# Refuses any other starting status. Run it only after verify-tickets.sh passes.
# Usage: advance-spec.sh <spec-path>
set -uo pipefail

spec="${1:-}"
[ -n "$spec" ] || { echo "usage: advance-spec.sh <spec-path>" >&2; exit 2; }
[ -f "$spec" ] || { echo "advance-spec: no such spec: $spec" >&2; exit 1; }
first="$(sed -n 1p "$spec")"
[ "$first" = "Status: ready_for_planning" ] || { echo "advance-spec: spec status must be ready_for_planning, not '${first:-empty}': $spec" >&2; exit 1; }

tmp="$(mktemp "${spec}.XXXXXX")" || exit 1
{ echo "Status: planned"; tail -n +2 "$spec"; } >"$tmp" && mv "$tmp" "$spec" || { rm -f "$tmp"; exit 1; }
echo "Status: planned"
