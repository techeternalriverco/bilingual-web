#!/usr/bin/env bash
# Queue a committed Brief for this repo's ship-queued-briefs. This is its public
# entry point: anyone who queues a Brief, inside the repo or out, goes through it.
# Usage: enqueue.sh <brief-path>   (relative to the repo root, or absolute)
set -euo pipefail
source "$(dirname "$0")/lib.sh"
command -v jq >/dev/null || die "jq is required"

brief="${1:-}"
[ -n "$brief" ] || die "usage: enqueue.sh <brief-path>"
case "$brief" in /*) ;; *) brief="$repo/$brief" ;; esac
dir="$(cd "$(dirname "$brief")" 2>/dev/null && pwd)" || die "no such directory: $(dirname "$brief")"
brief="$dir/$(basename "$brief")"
brief="${brief#"$repo"/}"
case "$brief" in briefs/*) ;; *) die "brief must live under briefs/: $brief" ;; esac
[ -f "$repo/$brief" ] || die "no such Brief: $brief"
git -C "$repo" cat-file -e "HEAD:$brief" 2>/dev/null || die "Brief is not committed: $brief"

# The queue is append-only: each line moves one Brief to queued, started, done,
# partial, or blocked, and a Brief's latest line is its state.
mkdir -p "$repo/.pipeline"
touch "$queue"
state="$(latest_state "$brief")"
case "$state" in queued|started|blocked) die "already $state: $brief" ;; esac
jq -nc --arg ts "$(date -u +%FT%TZ)" --arg brief "$brief" '{ts: $ts, brief: $brief, state: "queued"}' >>"$queue"
echo "queued $brief"
