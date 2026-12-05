#!/usr/bin/env bash
# A worker's line to the run's status file, and its question to the Firstmate.
# Usage: report.sh <env-file> info <message>
#        report.sh <env-file> ask <implement|review> <question>
#        report.sh <env-file> report <code> [args...]
#   info:   progress. Logged only.
#   ask:    logged as "[ask] <stage>: <question>", so decide.sh knows who asked,
#           then asked of the coordinator (the Firstmate) with
#           `orca orchestration ask`; Orca wakes the worker with the answer.
#   report: checks the code's precondition, logs the report's canonical text,
#           and prints it. The worker then sends worker_done with exactly that
#           text, as its Orca preamble says; this script sends nothing. Codes:
#     tickets-implemented          every Ticket completed, worktree clean
#     findings <file>              the file exists under $MAIN/.pipeline/
#     fixes <file>                 the same, and the worktree is clean
#     respec-implemented           every Ticket completed, worktree clean
#     narrow <file>                the file exists under $MAIN/.pipeline/: the
#                                  findings left after the last fix round
#                                  (review-file.sh exit 5); advance.sh refuses
#                                  it: the Firstmate narrows the Spec.
#     narrowed-implemented         every Ticket completed, worktree clean
#     decision-applied <summary>   worktree clean
#     merged [<detail>]            $BRANCH is merged into $TARGET; the text
#                                  names the merge commit, then the detail
#     failed <implement|review> <text>
#                                  a failure the worker cannot resolve; logged
#                                  as a report, so ship-brief's next.sh reads it
#                                  as the Firstmate's move, and advance.sh
#                                  refuses it: the Firstmate decides it.
#   (superseded and cancelled Tickets count as completed.)
# Exit codes: 0 logged (and asked); 1 usage; 2 the report's precondition is
# not met (reason on stderr, nothing logged); 3 the ask is logged but Orca
# refused it.
# The status file is what ship-brief's next.sh reads: a run whose last
# entry is a report or an ask waits on the Firstmate, as does one whose last
# entry is a fail, which only launch.sh writes.
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"
level="${2:-}"
shift 2 || true

usage() { die "usage: report.sh <env-file> <info <message>|ask <implement|review> <question>|report <code> [args...]>"; }
refuse() { fail 2 "$*; nothing logged"; }
need_clean() { worktree_clean || refuse "the worktree has uncommitted changes: $WORKTREE"; }
need_tickets_completed() {
  local left
  left="$(unfinished_tickets completed)"
  [ -z "$left" ] || refuse "not every Ticket is completed:"$'\n'"$left"
}
# The findings file, as an absolute path under $MAIN/.pipeline/.
pipeline_file() {
  local f="${1:-}" dir
  [ -n "$f" ] || usage
  case "$f" in /*) ;; *) f="$MAIN/.pipeline/$f" ;; esac
  dir="$(cd "$(dirname "$f")" 2>/dev/null && pwd -P)" || refuse "no such file: $f"
  f="$dir/$(basename "$f")"
  [ "$dir" = "$(cd "$MAIN/.pipeline" && pwd -P)" ] || refuse "not under $MAIN/.pipeline/: $f"
  [ -f "$f" ] || refuse "no such file: $f"
  printf '%s\n' "$f"
}

case "$level" in
  info)
    [ -n "${1:-}" ] || usage
    log info "$1"
    ;;
  ask)
    stage="${1:-}" question="${2:-}"
    case "$stage" in implement|review) ;; *) usage ;; esac
    [ -n "$question" ] || usage
    log ask "$stage: $question"
    require_orca
    "$ORCA" orchestration ask --question "[ship-spec $SLUG] $stage asks: $question (status: $STATUS_FILE, env: $ENV_FILE)" ||
      fail 3 "the question is logged but orca ask failed; ask your coordinator as your Orca preamble says"
    ;;
  report)
    code="${1:-}"
    case "$code" in
      tickets-implemented | respec-implemented | narrowed-implemented)
        need_tickets_completed
        need_clean
        text="$(report_text "$code")"
        ;;
      findings | narrow)
        f="$(pipeline_file "${2:-}")"
        text="$(report_text "$code" "$f")"
        ;;
      fixes)
        f="$(pipeline_file "${2:-}")"
        need_clean
        text="$(report_text fixes "$f")"
        ;;
      decision-applied)
        [ -n "${2:-}" ] || usage
        need_clean
        text="$(report_text decision-applied "$2")"
        ;;
      merged)
        git -C "$MAIN" merge-base --is-ancestor "$BRANCH" "$TARGET" 2>/dev/null || refuse "$BRANCH is not merged into $TARGET"
        m="$(merge_commit)"
        [ -n "$m" ] || refuse "no merge commit for $BRANCH on $TARGET"
        text="$(report_text merged "$TARGET" "$m" "${2:-}")"
        ;;
      failed)
        case "${2:-}" in implement|review) ;; *) usage ;; esac
        [ -n "${3:-}" ] || usage
        text="$(report_text failed "$2" "$3")"
        ;;
      *) usage ;;
    esac
    log report "$text"
    printf '%s\n' "$text"
    ;;
  *) usage ;;
esac
