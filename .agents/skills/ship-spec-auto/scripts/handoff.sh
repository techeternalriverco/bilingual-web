#!/usr/bin/env bash
# Hand work between the implement and review agents of one run.
# Usage: handoff.sh <env-file> <implement|review> <message>
#   implement: the review agent sends findings or a Spec revision to the pi pane.
#   review:    the implement agent tells the review agent its fixes are committed.
# Logs the handoff in the status file, waits until the receiving agent is idle,
# then prompts it with "[ship-spec-auto <slug>] <message>".
source "$(dirname "$0")/lib.sh"
require_herdr
load_env "${1:-}"
to="${2:-}"
message="${3:-}"
[ -n "$message" ] || die "usage: handoff.sh <env-file> <implement|review> <message>"
case "$to" in
  implement) pane="${IMPLEMENT_PANE:-}" ;;
  review) pane="${REVIEW_PANE:-}" ;;
  *) die "target must be implement or review" ;;
esac
[ -n "$pane" ] || die "no ${to} pane recorded in $ENV_FILE"

printf -- '- %s [handoff->%s] %s\n' "$(date '+%F %T')" "$to" "$message" >>"$STATUS_FILE"
herdr agent wait "$pane" --until idle --until done >/dev/null
# A handoff that never takes goes to the Firstmate, which can press Enter in
# that pane or prompt it again.
if ! "$SCRIPTS_DIR/prompt.sh" "$pane" "[ship-spec-auto $SLUG] $message (env: $ENV_FILE)" "$STATUS_FILE"; then
  "$SCRIPTS_DIR/report.sh" "$ENV_FILE" ask "Handoff to the $to agent in pane $pane did not start: \"$message\". Check that pane, then press Enter in it or prompt it again with prompt.sh."
  exit 1
fi
