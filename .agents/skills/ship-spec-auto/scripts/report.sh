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

printf -- '- %s [%s] %s\n' "$(date '+%F %T')" "$level" "$message" >>"$STATUS_FILE"

herdr notification show "ship-spec-auto $SLUG: $level" --body "$message" --sound none >/dev/null || true

case "$level" in
  ask | fail) instruction="Decide it against the Brief ($BRIEF), as ship-brief says." ;;
  done) instruction="Record the result in the Brief's report note and continue ship-brief." ;;
  *) exit 0 ;;
esac
# Only type into the Firstmate Agent's conversation once it is ready for input.
herdr agent wait "$FIRSTMATE_PANE" --until idle --until done >/dev/null
herdr agent prompt "$FIRSTMATE_PANE" "[ship-spec-auto $SLUG] $level: $message (status: $STATUS_FILE, tab: $TAB, pane: ${HERDR_PANE_ID:-unknown}). $instruction" >/dev/null
