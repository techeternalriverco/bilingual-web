#!/usr/bin/env bash
# The Firstmate hands the next piece of work to a stage's worker: review
# findings to fix, or fixes to review again. Orca delivers it whether the
# worker is still open or already closed, so the message names the env file
# and the stage for a worker that starts without its earlier context.
# Usage: handoff.sh <env-file> <implement|review> <message>
# Logs the handoff in the status file once Orca took the message.
# Exit codes: 0 sent and logged; 1 usage, no worker for the stage, or Orca
# refused the message (nothing logged).
source "$(dirname "$0")/lib.sh"
require_orca
load_env "${1:-}"
to="${2:-}"
message="${3:-}"
[ -n "$message" ] || die "usage: handoff.sh <env-file> <implement|review> <message>"
case "$to" in
  implement) dispatch="${IMPLEMENT_DISPATCH:-}" ;;
  review) dispatch="${REVIEW_DISPATCH:-}" ;;
  *) die "target must be implement or review" ;;
esac
[ -n "$dispatch" ] || die "no $to worker recorded in $ENV_FILE; start it with spawn.sh"

body="$message
Env file: $ENV_FILE. Follow \"Stage: $to\" in $MAIN/.agents/skills/ship-issue-spec/SKILL.md, and finish with worker_done."
"$ORCA" orchestration send --to "dispatch:$dispatch" --subject "[ship-issue-spec $SLUG] $message" --body "$body" ||
  die "orca send to the $to worker (dispatch $dispatch) failed"
log "handoff->$to" "$message"
