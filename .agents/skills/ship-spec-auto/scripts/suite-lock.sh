#!/usr/bin/env bash
# Run a full test suite under one machine-wide lock, so at most one full suite
# runs at a time across every repo and pipeline on this machine. Pipelines in
# different repos otherwise run their suites at once and time out under the load.
# Usage: suite-lock.sh <label> <command> [args...]
# <label> names the holder (the pipeline's $LABEL, or <repo>-verify).
# Waits up to SUITE_LOCK_WAIT seconds (default 1800) for the lock, then exits
# 75. Otherwise runs the command and exits with its status; the lock is
# released on any exit. A lock whose holder process is gone is stale and is
# taken over.
set -euo pipefail

label="${1:-}"
[ -n "$label" ] && [ $# -ge 2 ] || {
  echo "usage: suite-lock.sh <label> <command> [args...]" >&2
  exit 1
}
shift

lock="${XDG_CACHE_HOME:-$HOME/.cache}/ship-spec-auto/full-suite.lock"
mkdir -p "$(dirname "$lock")"
wait_max="${SUITE_LOCK_WAIT:-1800}"
start="$(date +%s)"
announced=""

while ! mkdir "$lock" 2>/dev/null; do
  holder="$(cat "$lock/holder" 2>/dev/null || true)"
  pid="${holder%%$'\t'*}"
  # The holder writes its file right after mkdir; give it a moment before
  # judging an empty lock stale.
  age=$(($(date +%s) - $(stat -f %m "$lock" 2>/dev/null || stat -c %Y "$lock" 2>/dev/null || date +%s)))
  if { [ -n "$pid" ] && ! kill -0 "$pid" 2>/dev/null; } || { [ -z "$pid" ] && [ "$age" -ge 60 ]; }; then
    rm -rf "$lock"
    continue
  fi
  if [ $(($(date +%s) - start)) -ge "$wait_max" ]; then
    echo "suite-lock: still held after ${wait_max}s by: ${holder#*$'\t'}" >&2
    exit 75
  fi
  if [ -z "$announced" ] && [ -n "$holder" ]; then
    echo "suite-lock: waiting for ${holder#*$'\t'}" >&2
    announced=1
  fi
  sleep 5
done

trap 'rm -rf "$lock"' EXIT
printf '%s\t%s since %s\n' "$$" "$label" "$(date '+%H:%M:%S')" >"$lock/holder"
"$@"
