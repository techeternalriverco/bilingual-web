#!/usr/bin/env bash
# The Firstmate's move after a worker_done: read the status file's last entry
# and, when it is a report that needs no decision, run its next step:
#   Tickets implemented                           spawn.sh review
#   Findings in <file>                            handoff.sh implement "Fix the findings in <file>"
#   Fixes committed for <file>,
#   Spec revised and implemented: review in full,
#   Spec narrowed and implemented: check what was dropped,
#   Decision applied: <summary>                   handoff.sh review "<report>: review again"
#   Merged into <target> at <sha>[; <detail>]     cleanup.sh
# Prints the report and what it ran. Any other last entry changes nothing.
# Usage: advance.sh <env-file>
# Exit codes: 0 advanced; 1 usage, or no entry in the status file;
# 2 a worker has the move (info, answer, or handoff last): wait for Orca;
# 3 the Firstmate must decide (an ask, a fail, a Failed report, or a
# Fix rounds used up report: narrow the scope);
# 4 the run is done; 5 a report this script does not know; 6 the step it ran
# failed (its reason above; nothing logged, so run advance.sh again once the
# cause is fixed).
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"

last="$(entries | tail -n1)"
[ -n "$last" ] || die "no entry in $STATUS_FILE"
IFS=$'\t' read -r level message <<<"$last"

case "$level" in
  report) ;;
  ask) fail 3 "the Firstmate's move: decide the question with decide.sh: $message" ;;
  fail) fail 3 "the Firstmate's move: launch.sh failed: $message" ;;
  done) fail 4 "the run is done: $message" ;;
  *) fail 2 "a worker's move: the last entry is [$level] $message" ;;
esac

parsed="$(report_code "$message")" || fail 5 "not a report advance.sh knows: $message"
IFS=$'\t' read -r code arg <<<"$parsed"
run() {
  printf 'report: %s\nrun: %s\n' "$message" "$(basename "$1") ${*:2}"
  "$@" || fail 6 "$(basename "$1") failed; nothing advanced"
}
case "$code" in
  tickets-implemented) run "$SCRIPTS_DIR/spawn.sh" "$ENV_FILE" review ;;
  findings) run "$SCRIPTS_DIR/handoff.sh" "$ENV_FILE" implement "Fix the findings in $arg" ;;
  fixes | respec-implemented | narrowed-implemented | decision-applied) run "$SCRIPTS_DIR/handoff.sh" "$ENV_FILE" review "$(review_again "$message")" ;;
  merged) run "$SCRIPTS_DIR/cleanup.sh" "$ENV_FILE" ;;
  failed) fail 3 "the Firstmate's move: decide the failure and pass the answer with handoff.sh: $message" ;;
  narrow) fail 3 "the Firstmate's move: narrow the Spec to drop what the findings concern, then handoff.sh implement \"Spec narrowed: resume\": $message" ;;
esac
