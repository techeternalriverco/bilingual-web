#!/usr/bin/env bash
# The Implement worker starts and finishes one Ticket. <NN> selects the one
# file $WORKTREE/$TODO_DIR/<NN>-*.md.
# start: sets the Ticket in_progress, and the Spec implementing when it is
#   planned. Commits nothing: the status changes go into the Ticket's commit.
# done: once the Ticket's work and validation results are committed (the
#   worktree must be clean), sets it completed, commits that status change
#   alone as "docs: mark <Spec title> Ticket <NN> completed", and logs
#   "Ticket <NN> completed".
# Usage: ticket.sh <env-file> <start|done> <NN>
# Exit codes: 0 done; 1 usage, or no Ticket or several for <NN>; 2 (done) the
# worktree has uncommitted changes; 3 the status move is refused (the
# set-status.sh reason on stderr).
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"
verb="${2:-}" nn="${3:-}"
case "$verb" in start|done) ;; *) die "usage: ticket.sh <env-file> <start|done> <NN>" ;; esac
case "$nn" in [0-9][0-9]) ;; *) die "<NN> must be a two-digit Ticket number: ${nn:-<none>}" ;; esac

matches=()
for t in "$WORKTREE/$TODO_DIR/$nn"-*.md; do
  [ -f "$t" ] && matches+=("$t")
done
[ "${#matches[@]}" -eq 1 ] || die "${#matches[@]} Tickets match $TODO_DIR/$nn-*.md; want one"
ticket="${matches[0]}"
spec="$WORKTREE/$SPEC"

case "$verb" in
  start)
    set_ticket_status "$ticket" in_progress || exit 3
    [ "$(spec_status "$spec")" != planned ] || set_spec_status "$spec" implementing || exit 3
    printf 'Ticket %s in_progress; Spec %s\n' "$nn" "$(spec_status "$spec")"
    ;;
  done)
    worktree_clean || fail 2 "commit the Ticket's work and validation results first; the worktree has uncommitted changes: $WORKTREE"
    if [ "$(spec_status "$ticket")" != completed ]; then
      set_ticket_status "$ticket" completed || exit 3
      git -C "$WORKTREE" commit -q -m "docs: mark $(spec_title "$spec") Ticket $nn completed" -- "$ticket"
    fi
    log info "Ticket $nn completed"
    printf 'Ticket %s completed\n' "$nn"
    ;;
esac
