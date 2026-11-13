#!/usr/bin/env bash
# Record pipeline progress; hand decisions to the Firstmate Agent, which makes
# them against the Brief. Notifications stay silent: the user follows the Brief
# through its status and report note in the laboratory vault.
# Usage: report.sh <env-file> <info|done|ask|fail> <message>
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"
level="${2:-}"
message="${3:-}"
case "$level" in info|done|ask|fail) ;; *) die "level must be info, done, ask, or fail" ;; esac

# An ask or fail line names the asking pane, so a Firstmate that missed the
# prompt below can still answer it from the status file.
case "$level" in
  ask | fail) printf -- '- %s [%s] (pane %s) %s\n' "$(date '+%F %T')" "$level" "${HERDR_PANE_ID:-unknown}" "$message" >>"$STATUS_FILE" ;;
  *) printf -- '- %s [%s] %s\n' "$(date '+%F %T')" "$level" "$message" >>"$STATUS_FILE" ;;
esac

herdr notification show "ship-spec-auto $SLUG: $level" --body "$message" --sound none >/dev/null || true

case "$level" in
  ask | fail) instruction="Decide it against the Brief ($BRIEF), as ship-brief says." ;;
  done) instruction="Record the result in the Brief's report note and continue ship-brief." ;;
  *) exit 0 ;;
esac
# Find the Firstmate by its agent name, owner= in SETTINGS.conf lowercased, so
# a Firstmate restarted in another pane still hears the run; fall back to the
# pane it launched from.
firstmate="$FIRSTMATE_PANE"
if [ -n "${FIRSTMATE_AGENT:-}" ] && found="$(herdr agent get "$FIRSTMATE_AGENT" 2>/dev/null)"; then
  firstmate="$(jq -r '.result.agent.pane_id // empty' <<<"$found")"
  firstmate="${firstmate:-$FIRSTMATE_PANE}"
fi
# Only type into the Firstmate Agent's conversation once it is ready for input.
herdr agent wait "$firstmate" --until idle --until done >/dev/null
"$SCRIPTS_DIR/prompt.sh" "$firstmate" "[ship-spec-auto $SLUG] $level: $message (status: $STATUS_FILE, tab: $TAB, pane: ${HERDR_PANE_ID:-unknown}). $instruction" "$STATUS_FILE"
