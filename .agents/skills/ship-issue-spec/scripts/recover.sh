#!/usr/bin/env bash
# Closed-loop recovery for a stage worker that stopped without worker_done.
# Usage:
#   recover.sh <env-file> nudge <implement|review> "<message>"
#   recover.sh <env-file> respawn <implement|review> "<reason>"
#
# nudge: sends a --type handoff wake message and verifies via worker-show that
# the worker transitions to activity=working.
#   Exit 0: worker verified working
#   Exit 1: usage, missing dispatch, or Orca send refused
#   Exit 2: worker remained idle after polling (wedged)
#   Exit 3: worker is no longer live (exited/settled)
#
# respawn: enforces MAX_STAGE_RESPAWNS (default 2), stops a still-live wedged
# dispatch cleanly (refusing on stop_unknown/error), clears <STAGE>_DISPATCH,
# increments <STAGE>_RESPAWNS in run.env, and spawns a fresh worker.
#   Exit 0: fresh worker started
#   Exit 1: usage, missing dispatch, stop failure, or spawn failure
#   Exit 4: respawn limit reached for this stage
source "$(dirname "$0")/lib.sh"
require_orca
load_env "${1:-}"
action="${2:-}"
stage="${3:-}"
text="${4:-}"

case "$action" in
  nudge | respawn) ;;
  *) die "usage: recover.sh <env-file> <nudge|respawn> <implement|review> <text>" ;;
esac
case "$stage" in
  implement) var=IMPLEMENT_DISPATCH; count_var=IMPLEMENT_RESPAWNS ;;
  review) var=REVIEW_DISPATCH; count_var=REVIEW_RESPAWNS ;;
  *) die "stage must be implement or review" ;;
esac
[ -n "$text" ] || die "usage: recover.sh <env-file> $action <implement|review> <text>"

dispatch="${!var:-}"
[ -n "$dispatch" ] || die "no $stage worker recorded in $ENV_FILE; start it with spawn.sh"

poll_attempts="${RECOVER_POLL_ATTEMPTS:-5}"
poll_interval="${RECOVER_POLL_INTERVAL:-2}"
max_respawns="${MAX_STAGE_RESPAWNS:-2}"

show_worker() {
  "$ORCA" orchestration worker-show --environment local --dispatch "$1" --json 2>/dev/null || true
}

if [ "$action" = nudge ]; then
  body="$text
Env file: $ENV_FILE. Follow \"Stage: $stage\" in $MAIN/.agents/skills/ship-issue-spec/SKILL.md, and finish with worker_done."
  receipt="$("$ORCA" orchestration send --to "dispatch:$dispatch" --type handoff --priority high \
    --subject "[ship-issue-spec $SLUG] $text" --body "$body" --json 2>&1)" ||
    die "orca send to the $stage worker (dispatch $dispatch) failed: $receipt"
  followup="$(jq -r '[.. | objects | .dispatchId? | strings][0] // empty' <<<"$receipt" 2>/dev/null || true)"
  if [ -n "$followup" ] && [ "$followup" != "$dispatch" ]; then
    dispatch="$followup"
    printf '%s=%q\n' "$var" "$dispatch" >>"$ENV_FILE"
  fi

  attempt=0
  last_state=""
  last_liveness=""
  last_activity=""
  while [ "$attempt" -lt "$poll_attempts" ]; do
    attempt=$((attempt + 1))
    info="$(show_worker "$dispatch")"
    last_liveness="$(jq -r '.result.liveness // empty' <<<"$info" 2>/dev/null || true)"
    last_activity="$(jq -r '.result.activity // empty' <<<"$info" 2>/dev/null || true)"
    last_state="$(jq -r '.result.state // empty' <<<"$info" 2>/dev/null || true)"
    if [ "$last_liveness" = "exited" ] || [ "$last_state" = "stopped" ] || [ "$last_state" = "failed" ] || [ "$last_state" = "succeeded" ]; then
      log info "Nudge found $stage worker ($dispatch) no longer live ($last_liveness/$last_state)"
      fail 3 "the $stage worker ($dispatch) is no longer live ($last_liveness/$last_state)"
    fi
    if [ "$last_activity" = "working" ]; then
      log info "Nudged $stage worker ($dispatch): verified working"
      printf 'nudge ok dispatch=%s\n' "$dispatch"
      exit 0
    fi
    if [ "$attempt" -lt "$poll_attempts" ] && [ "$poll_interval" != "0" ]; then
      sleep "$poll_interval"
    fi
  done

  log info "Nudge left $stage worker ($dispatch) idle (liveness=${last_liveness:-unknown}, activity=${last_activity:-unknown})"
  fail 2 "the $stage worker ($dispatch) stayed idle after handoff nudge"
fi

# respawn
respawns="${!count_var:-0}"
case "$respawns" in
  '' | *[!0-9]*) respawns=0 ;;
esac
if [ "$respawns" -ge "$max_respawns" ]; then
  fail 4 "$stage worker respawn limit ($max_respawns) reached for $SLUG; escalate to the caller"
fi

info="$(show_worker "$dispatch")"
liveness="$(jq -r '.result.liveness // empty' <<<"$info" 2>/dev/null || true)"
state="$(jq -r '.result.state // empty' <<<"$info" 2>/dev/null || true)"
if [ "$liveness" != "exited" ] && [ "$state" != "stopped" ] && [ "$state" != "succeeded" ] && [ "$state" != "failed" ]; then
  stop_out="$("$ORCA" orchestration worker-stop --environment local --dispatch "$dispatch" --json 2>&1)" ||
    die "worker-stop for $stage ($dispatch) failed; refusing to respawn: $stop_out"
fi

next_respawns=$((respawns + 1))
printf '%s=\x27\x27\n%s=%d\n' "$var" "$count_var" "$next_respawns" >>"$ENV_FILE"
spawn_out="$("$SCRIPTS_DIR/spawn.sh" "$ENV_FILE" "$stage")" ||
  die "spawn.sh failed while respawning $stage after stopping $dispatch"
# shellcheck disable=SC1090
source "$ENV_FILE"
new_dispatch="${!var:-}"
log info "Respawned $stage worker ($dispatch -> ${new_dispatch:-unknown}, attempt $next_respawns/$max_respawns): $text"
printf '%s\n' "$spawn_out"
