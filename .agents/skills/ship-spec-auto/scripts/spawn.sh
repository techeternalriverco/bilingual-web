#!/usr/bin/env bash
# Start the sub-agent for a stage and hand it the env file.
# Usage: spawn.sh <env-file> <plan|implement|review> [pane-id]
# Without pane-id, splits a new pane beside the calling pane.
# plan and review run on Claude; implement runs on $IMPLEMENT_AGENT (pi or claude).
# The started pane is recorded in the env file as <STAGE>_PANE so the
# implement and review agents can hand work to each other with handoff.sh.
source "$(dirname "$0")/lib.sh"
require_herdr
load_env "${1:-}"
stage="${2:-}"
case "$stage" in plan|implement|review) ;; *) die "stage must be plan, implement, or review" ;; esac

kind=claude
[ "$stage" = implement ] && kind="${IMPLEMENT_AGENT:-claude}"

pane="${3:-}"
if [ -z "$pane" ]; then
  pane="$(herdr pane split --current --direction right --cwd "$WORKTREE" --no-focus | jq -r '.result.pane.pane_id')"
fi

# Herdr caps agent names at 32 chars: cut the base to 22 so "-implement" fits.
# Env files written before LABEL existed fall back to the bare slug.
name="$(printf '%s' "${LABEL:-$SLUG}" | cut -c1-22 | sed -E 's/-+$//')-$stage"
case "$kind" in
  claude)
    args=(--dangerously-skip-permissions -n "$name")
    prompt="/ship-spec-auto $stage $ENV_FILE"
    ;;
  pi)
    # --approve trusts the worktree's .agents/skills without a dialog.
    args=(--approve --model "${IMPLEMENT_MODEL:-openai-codex/gpt-6.1-sol:high}" -n "$name")
    prompt="/skill:ship-spec-auto $stage $ENV_FILE"
    ;;
  *) die "unsupported agent kind: $kind" ;;
esac

if ! wait_shell_ready "$pane" || ! herdr agent start "$name" --kind "$kind" --pane "$pane" --timeout 60000 -- "${args[@]}"; then
  msg="Agent $name ($kind) did not become ready in pane $pane (tab $TAB). Check it for a trust or startup dialog."
  # The Firstmate Agent runs launch itself and cannot be prompted while busy; fail directly.
  [ "${HERDR_PANE_ID:-}" = "$FIRSTMATE_PANE" ] && die "$msg"
  "$SCRIPTS_DIR/report.sh" "$ENV_FILE" ask "$msg"
  exit 1
fi
var="$(printf '%s' "$stage" | tr '[:lower:]' '[:upper:]')_PANE"
printf '%s=%q\n' "$var" "$pane" >>"$ENV_FILE"
if ! "$SCRIPTS_DIR/prompt.sh" "$name" "$prompt" "$STATUS_FILE"; then
  msg="Agent $name ($kind) in pane $pane did not start on \"$prompt\". Check that pane, then press Enter in it or prompt it again with prompt.sh."
  [ "${HERDR_PANE_ID:-}" = "$FIRSTMATE_PANE" ] && die "$msg"
  "$SCRIPTS_DIR/report.sh" "$ENV_FILE" ask "$msg"
  exit 1
fi
