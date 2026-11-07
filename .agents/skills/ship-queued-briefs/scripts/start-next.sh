#!/usr/bin/env bash
# Take the oldest queued Brief, mark it started, and print its path. Prints
# "queue empty" when no Brief is queued.
# Usage: start-next.sh
set -euo pipefail
source "$(dirname "$0")/lib.sh"

brief="$(jq -rs '[to_entries[] | .value + {i: .key}] | group_by(.brief) | map(last)
  | map(select(.state == "queued")) | sort_by(.i) | .[0].brief // empty' "$queue" 2>/dev/null || true)"
if [ -z "$brief" ]; then
  echo "queue empty"
  exit 0
fi

jq -nc --arg ts "$(date -u +%FT%TZ)" --arg brief "$brief" '{ts: $ts, brief: $brief, state: "started"}' >>"$queue"
echo "$brief"
