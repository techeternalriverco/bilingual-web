#!/usr/bin/env bash
# Start a Claude sub-agent for a stage and hand it the env file.
# Usage: spawn.sh <env-file> <plan|implement> [pane-id]
# Without pane-id, splits a new pane beside the calling pane.
source "$(dirname "$0")/lib.sh"
require_herdr
load_env "${1:-}"
stage="${2:-}"
case "$stage" in plan|implement) ;; *) die "stage must be plan or implement" ;; esac

pane="${3:-}"
if [ -z "$pane" ]; then
  pane="$(herdr pane split --current --direction right --cwd "$WORKTREE" --no-focus | jq -r '.result.pane.pane_id')"
fi

# Herdr caps agent names at 32 chars: cut the base to 22 so "-implement" fits.
# Env files written before LABEL existed fall back to the bare slug.
name="$(printf '%s' "${LABEL:-$SLUG}" | cut -c1-22 | sed -E 's/-+$//')-$stage"
if ! wait_shell_ready "$pane" || ! herdr agent start "$name" --kind claude --pane "$pane" --timeout 60000 -- \
    --dangerously-skip-permissions -n "$name"; then
  msg="Agent $name did not become ready in pane $pane (tab $TAB). Check it for a trust or startup dialog."
  # The Firstmate Agent runs launch itself and cannot be prompted while busy; fail directly.
  [ "${HERDR_PANE_ID:-}" = "$FIRSTMATE_PANE" ] && die "$msg"
  "$SCRIPTS_DIR/report.sh" "$ENV_FILE" ask "$msg"
  exit 1
fi
herdr agent prompt "$name" "/ship-spec-auto $stage $ENV_FILE" >/dev/null
