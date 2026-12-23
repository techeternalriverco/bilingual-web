#!/usr/bin/env bash
# Start the Orca worker for a stage in the Spec's worktree. The Firstmate runs
# it: launch.sh for implement, and itself for review once the Implement worker
# reports its Tickets done.
# Usage: spawn.sh <env-file> <implement|review>
# review runs on $REVIEW_AGENT (default antigravity) with $REVIEW_MODEL;
# implement runs on $IMPLEMENT_AGENT (default pi) with $IMPLEMENT_MODEL.
# The worker's Dispatch ID is recorded in the env file as <STAGE>_DISPATCH, so
# handoff.sh can message it, and the Run that owns it as RUN.
# Exit codes: 0 started; 1 the stage already has a worker, or Orca failed
# (reason on stderr).
source "$(dirname "$0")/lib.sh"
require_orca
load_env "${1:-}"
stage="${2:-}"
case "$stage" in implement|review) ;; *) die "stage must be implement or review" ;; esac
var="$(printf '%s' "$stage" | tr '[:lower:]' '[:upper:]')_DISPATCH"
[ -z "${!var:-}" ] || die "the $stage worker already started: dispatch ${!var}; message it with handoff.sh"

if [ "$stage" = implement ]; then
  agent="${IMPLEMENT_AGENT:-pi}"
  stage_model="${IMPLEMENT_MODEL:-}"
else
  agent="${REVIEW_AGENT:-antigravity}"
  stage_model="${REVIEW_MODEL:-}"
fi
model=()
# Model format: "<model>" with an optional ":<effort>" (for pi, "<provider>/<id>[:<thinking>]").
if [ -n "$stage_model" ]; then
  model=(--model "${stage_model%%:*}")
  [[ "$stage_model" == *:* ]] && model+=(--effort "${stage_model##*:}")
fi

spec_file="$RUN_DIR/$stage.spec.md"
cat >"$spec_file" <<SPEC
ship-issue-spec $stage stage for $SLUG.
Read $MAIN/.agents/skills/ship-issue-spec/SKILL.md and follow its "Stage: $stage" section with the env file $ENV_FILE. Your coordinator is the Firstmate.
Finish each piece of work that section ends with a report by sending worker_done with that report.
SPEC

receipt="$("$ORCA" orchestration worker-start --environment local --worktree "path:$WORKTREE" --agent "$agent" ${model[@]+"${model[@]}"} \
  --task-title "$LABEL $stage" --spec-file "$spec_file" --json 2>&1)" || die "worker-start for $stage failed: $receipt"
dispatch="$(jq -r '[.. | objects | .dispatchId? | strings][0] // empty' <<<"$receipt" 2>/dev/null || true)"
[ -n "$dispatch" ] || die "worker-start for $stage returned no Dispatch ID: $receipt"
printf '%s=%q\n' "$var" "$dispatch" >>"$ENV_FILE"
if [ -z "${RUN:-}" ]; then
  run="$("$ORCA" orchestration worker-show --environment local --dispatch "$dispatch" --json 2>/dev/null | jq -r '.result.runId // empty' 2>/dev/null || true)"
  [ -z "$run" ] || printf 'RUN=%q\n' "$run" >>"$ENV_FILE"
fi
log info "Started the $stage worker ($agent): dispatch $dispatch"
printf '%s dispatch=%s\n' "$stage" "$dispatch"
