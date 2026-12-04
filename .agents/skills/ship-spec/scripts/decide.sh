#!/usr/bin/env bash
# Answer the run's open question with the Firstmate's decision. Who asked is
# the stage in the status file's last [ask] entry ("[ask] <stage>: ..."), which
# report.sh writes. The kind of decision picks the reply, and the handoff when
# the Review worker asked, since it changes no code:
#   kind     Implement worker asked      Review worker asked
#   spec     "Spec revised: resume"      "Spec revised: wait for the handoff",
#                                        then handoff implement "Spec revised: resume"
#   code     "<decision>"                "<decision>: wait for the handoff", then
#                                        handoff implement "Apply the decision: <decision>"
#   answer   "<decision>"                "<decision>"
# spec requires the revised Spec to be committed on $TARGET first: it must
# differ from $SPEC_SHA below its first line.
# Order: the reply first, logged as [answer] once Orca took it, then the
# handoff, logged by handoff.sh. When the handoff fails, the question is
# answered and the asker waits for a handoff that was not sent: send it with
# the handoff.sh command printed on stderr. Never run decide.sh again for it.
# Usage: decide.sh <env-file> <message-id> <spec|code|answer> <decision>
#   <message-id>: the id of the question Orca woke the Firstmate with.
# Exit codes: 0 answered (and handed off); 1 usage, or no open question in
# the status file; 2 kind spec but the Spec on $TARGET is unchanged (nothing
# sent); 3 Orca refused the reply (nothing logged; the question is still
# open); 4 the reply is sent and logged but the handoff failed.
source "$(dirname "$0")/lib.sh"
require_orca
load_env "${1:-}"
id="${2:-}" kind="${3:-}" decision="${4:-}"
[ -n "$id" ] && [ -n "$decision" ] || die "usage: decide.sh <env-file> <message-id> <spec|code|answer> <decision>"
case "$kind" in spec|code|answer) ;; *) die "kind must be spec, code, or answer" ;; esac

# The open question: the last [ask], with no [answer] after it.
asker="$(entries | awk -F'\t' '
  $1 == "ask" { split($2, a, ":"); s = a[1] }
  $1 == "answer" { s = "" }
  END { print s }')"
case "$asker" in
  implement|review) ;;
  *) die "no open question in $STATUS_FILE: its last [ask] is answered, or names no stage" ;;
esac

if [ "$kind" = spec ]; then
  cmp -s <(git -C "$MAIN" show "$SPEC_SHA:$SPEC" | tail -n +2) <(git -C "$MAIN" show "$TARGET:$SPEC" | tail -n +2) &&
    fail 2 "the Spec on $TARGET is unchanged since $SPEC_SHA; commit the revision with ship-brief's commit-specs.sh first"
fi

handoff=""
case "$kind/$asker" in
  spec/implement) reply="Spec revised: resume" ;;
  spec/review) reply="Spec revised: wait for the handoff" handoff="Spec revised: resume" ;;
  code/review) reply="$decision: wait for the handoff" handoff="Apply the decision: $decision" ;;
  *) reply="$decision" ;;
esac

"$ORCA" orchestration reply --id "$id" --body "$reply" || fail 3 "orca reply to $id failed; the question is still open"
if [ "$kind" = spec ]; then log answer "$reply ($decision)"; else log answer "$reply"; fi
[ -n "$handoff" ] || exit 0
"$SCRIPTS_DIR/handoff.sh" "$ENV_FILE" implement "$handoff" ||
  fail 4 "the Review worker is answered and waits, but the handoff failed; send it: bash $SCRIPTS_DIR/handoff.sh $ENV_FILE implement \"$handoff\""
