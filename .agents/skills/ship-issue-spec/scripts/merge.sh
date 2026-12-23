#!/usr/bin/env bash
# Usage: merge.sh <env-file> <land|rebase|validate|merge|ff|docs-only|respec> [<command> [args...]]
# land <command> [args...]: the Review worker's whole finish, safe to run
#   again after a failure was resolved: it skips what is already done.
#   1. Refuses (exit 8) while a Ticket in $TODO_DIR is not completed (merged,
#      superseded, and cancelled count too), or the Spec is neither
#      implementing nor completed before the merge.
#   2. Sets the Spec completed and commits "docs: mark <title> spec completed".
#   3. rebase, then validate with <command> unless the stamp
#      already matches, then merge. When $TARGET moved before the merge, it
#      logs "Target moved; rebasing again" and repeats this step, at most
#      twice more.
#   4. Sets every Ticket and the Spec merged, commits "docs: mark <title> spec
#      and tickets merged" on the branch, and fast-forwards $TARGET to it,
#      rebasing that commit when $TARGET moved since the merge.
#   Prints the merge commit's sha as stdout's last line. A failing suite exits
#   9 and prints the log path; other failures exit with the codes below.
# rebase: rebase the branch onto the target; exit 2 on conflict (aborted).
#   Keeps the validation stamp when it matched the branch and the target gained
#   only docs (see docs-only); removes it otherwise.
# validate <command> [args...]: run the full suite in the worktree, with
#   output also in $RUN_DIR/suite-<N>.log, and on exit 0 record
#   the branch's HEAD in $RUN_DIR/validated, the stamp merge
#   requires. On failure, removes the stamp, prints the log path, and exits
#   with the command's status.
# merge: merge the validated branch into the main checkout with --no-ff so the
#   Spec forms one group in history, then fast-forward the branch to the merge
#   commit so later commits on it stay linear.
# ff: fast-forward the main checkout to the branch (for the status commit made
#   after merge); needs no stamp.
# land, merge, and ff exit 3 if the main checkout has uncommitted changes to
# tracked files or is off target (untracked files do not count: git refuses a
# merge that would overwrite one), 4 if the branch is not a fast-forward of the
# target (another merge landed) or the merge failed, and 5 if the Spec on the
# branch differs from $SPEC_SHA anywhere but its status line. merge exits 6 if
# the branch's HEAD is not the one validate stamped.
# docs-only: exit 0 if every commit the target gained since the branch's base
#   touches only files under a specs/ or briefs/ folder (another Spec or Brief
#   was written while this one ran); exit 1 otherwise.
# respec: after the Firstmate revised the Spec on the target: exit 1 if the
#   Spec is unchanged below its first line (nothing done). Otherwise commits
#   any uncommitted work as "wip: checkpoint before Spec revision", rebases the
#   branch onto the target (exit 2 on conflict, aborted), moves SPEC_SHA in the
#   env file to the target's tip, sets a completed Spec back to implementing
#   and commits "docs: reopen <title> spec after its revision", logs
#   "Spec revised: <old>..<new>", and prints "<old-sha> <new-sha>" and then
#   the Spec's diff. Removes the stamp.
# land, rebase, and validate exit 7 if the worktree has uncommitted changes,
# untracked files included. Exit 1 is a usage error or another failure, with
# the reason on stderr.
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"
cmd="${2:-}"
[ $# -lt 2 ] || shift 2

stamp="$RUN_DIR/validated"

check_main() {
  [ "$(git -C "$MAIN" branch --show-current)" = "$TARGET" ] || fail 3 "the main checkout is not on $TARGET"
  [ -z "$(git -C "$MAIN" status --porcelain --untracked-files=no)" ] || fail 3 "the main checkout has uncommitted changes"
  # Only merge what was validated: the branch must already contain the target.
  git -C "$MAIN" merge-base --is-ancestor "$TARGET" "$BRANCH" || fail 4 "$TARGET moved: $BRANCH does not contain it"
  # The Spec is read-only for the pipeline apart from its status line.
  cmp -s <(git -C "$MAIN" show "$SPEC_SHA:$SPEC" | tail -n +2) \
    <(git -C "$MAIN" show "$BRANCH:$SPEC" | tail -n +2) || fail 5 "the Spec on $BRANCH differs from $SPEC_SHA below its status line"
}

# Exit 7 unless the worktree is clean, untracked files included.
clean_worktree() {
  worktree_clean || fail 7 "worktree has uncommitted changes: $WORKTREE"
}

# The files the target changed since the branch's base, one per line.
target_changes() {
  git -C "$MAIN" diff --name-only "$(git -C "$MAIN" merge-base "$TARGET" "$BRANCH")" "$TARGET"
}

# True when every file in the list $1 (non-empty) lies under specs/ or briefs/.
only_docs() {
  ! grep -qvE '(^|/)(specs|briefs)/' <<<"$1"
}

# True when the stamp names the branch's HEAD.
stamp_ok() {
  [ -f "$stamp" ] && [ "$(cat "$stamp")" = "$(git -C "$MAIN" rev-parse "$BRANCH")" ]
}

# Rebase the worktree's branch onto the target; exit 2 on conflict, aborted.
rebase_onto_target() {
  if ! git -C "$WORKTREE" rebase "$TARGET" >&2; then
    git -C "$WORKTREE" rebase --abort
    fail 2 "rebase onto $TARGET conflicts; aborted"
  fi
}

# git -C "$WORKTREE" commit of the given paths only: commit_paths <message> <path>...
commit_paths() {
  local message="$1"
  shift
  git -C "$WORKTREE" commit -q -m "$message" -- "$@"
}

do_rebase() {
  clean_worktree
  # A validated branch stays validated across a rebase that only brings in
  # docs, so a merge that lost the race to another Spec's docs need not run
  # the full suite again.
  local carry="" changed
  if stamp_ok; then
    changed="$(target_changes)"
    if [ -z "$changed" ] || only_docs "$changed"; then carry=1; fi
  fi
  rm -f "$stamp"
  rebase_onto_target
  [ -z "$carry" ] || git -C "$MAIN" rev-parse "$BRANCH" >"$stamp"
}

# do_validate <suite-fail-code> <command> [args...]: an empty code exits
# with the suite's own status.
do_validate() {
  local fail_code="$1" n log_file sha status
  shift
  clean_worktree
  cd "$WORKTREE"
  [ "$(git branch --show-current)" = "$BRANCH" ] || die "worktree is not on $BRANCH"
  rm -f "$stamp"
  [ $# -gt 0 ] || die "no full-suite command: pass the repository-wide checks as the command"
  n=1
  while [ -e "$RUN_DIR/suite-$n.log" ]; do n=$((n + 1)); done
  log_file="$RUN_DIR/suite-$n.log"
  sha="$(git rev-parse HEAD)"
  # PIPESTATUS keeps the command's status, which tee would otherwise hide.
  set +e
  "$@" 2>&1 | tee "$log_file"
  status="${PIPESTATUS[0]}"
  set -e
  if [ "$status" -ne 0 ]; then
    printf 'ship-issue-spec: full suite failed (exit %s); log: %s\n' "$status" "$log_file" >&2
    exit "${fail_code:-$status}"
  fi
  # A commit made while the suite ran was not validated.
  [ "$(git rev-parse HEAD)" = "$sha" ] || die "HEAD moved while the suite ran; validate again. Log: $log_file"
  printf '%s\n' "$sha" >"$stamp"
  printf 'ship-issue-spec: full suite passed at %s; log: %s\n' "$sha" "$log_file"
}

do_merge() {
  check_main
  stamp_ok || fail 6 "$BRANCH's HEAD did not pass validate"
  local title
  title="$(git -C "$MAIN" show "$BRANCH:$SPEC" | sed -n 's/^# //p' | head -n1)"
  git -C "$MAIN" merge --no-ff -m "Merge $BRANCH: ${title:-$SLUG}" -m "Spec: $SPEC" "$BRANCH" || fail 4 "the merge into $TARGET failed"
  git -C "$WORKTREE" merge --ff-only "$TARGET" || fail 4 "the branch could not fast-forward to the merge commit"
}

do_ff() {
  check_main
  git -C "$MAIN" merge --ff-only "$BRANCH" || fail 4 "$TARGET could not fast-forward to $BRANCH"
}

# try <function> [args...]: run it in a subshell that keeps errexit, and set
# rc to its exit status instead of exiting.
try() {
  set +e
  (
    set -e
    "$@"
  )
  rc=$?
  set -e
}

do_land() {
  local left m tries title spec_file="$WORKTREE/$SPEC" t changed
  title="$(spec_title "$spec_file")"
  left="$(unfinished_tickets completed merged)"
  [ -z "$left" ] || fail 8 "not every Ticket is completed:"$'\n'"$left"
  m="$(merge_commit)"
  if [ -z "$m" ]; then
    clean_worktree
    case "$(spec_status "$spec_file")" in
      completed) ;;
      implementing)
        set_spec_status "$spec_file" completed || die "the Spec's status move was refused"
        commit_paths "docs: mark $title spec completed" "$SPEC"
        ;;
      *) fail 8 "the Spec is $(spec_status "$spec_file"), not implementing or completed" ;;
    esac
    tries=0
    while :; do
      do_rebase
      if ! stamp_ok; then do_validate 9 "$@"; fi
      try do_merge
      case "$rc" in
        0) break ;;
        4 | 6)
          # Only a moved target (or a stale stamp) is worth another round.
          if [ "$rc" = 4 ] && git -C "$MAIN" merge-base --is-ancestor "$TARGET" "$BRANCH"; then exit 4; fi
          [ "$tries" -lt 2 ] || fail "$rc" "gave up after rebasing twice more"
          tries=$((tries + 1))
          [ "$rc" = 6 ] || log info "Target moved; rebasing again"
          ;;
        *) exit "$rc" ;;
      esac
    done
    m="$(merge_commit)"
    [ -n "$m" ] || die "merged, but no merge commit for $BRANCH found on $TARGET"
  fi

  # Mark merged on the branch, then bring $TARGET up to it.
  clean_worktree
  git -C "$WORKTREE" merge-base --is-ancestor "$m" HEAD || git -C "$WORKTREE" merge -q --ff-only "$m" ||
    fail 4 "the branch could not fast-forward to the merge commit $m"
  changed=0
  while IFS= read -r t; do
    [ "$(spec_status "$t")" = completed ] || continue
    set_ticket_status "$t" merged || die "a Ticket's status move was refused: $t"
    changed=1
  done < <(tickets)
  # A merge made by hand with merge.sh merge may have skipped completed.
  if [ "$(spec_status "$spec_file")" = implementing ]; then
    set_spec_status "$spec_file" completed || die "the Spec's status move was refused"
  fi
  if [ "$(spec_status "$spec_file")" = completed ]; then
    set_spec_status "$spec_file" merged || die "the Spec's status move was refused"
    changed=1
  fi
  if [ "$changed" = 1 ]; then
    commit_paths "docs: mark $title spec and tickets merged" "$SPEC" "$TODO_DIR"
  fi
  tries=0
  until git -C "$MAIN" merge-base --is-ancestor "$BRANCH" "$TARGET"; do
    [ "$tries" -le 2 ] || fail 4 "$TARGET could not fast-forward to $BRANCH after rebasing twice"
    tries=$((tries + 1))
    git -C "$MAIN" merge-base --is-ancestor "$TARGET" "$BRANCH" || rebase_onto_target
    try do_ff
    case "$rc" in 0 | 4) ;; *) exit "$rc" ;; esac
  done
  printf '%s\n' "$m"
}

do_respec() {
  local old="$SPEC_SHA" new title spec_file="$WORKTREE/$SPEC"
  new="$(git -C "$WORKTREE" rev-parse "$TARGET")"
  cmp -s <(git -C "$WORKTREE" show "$old:$SPEC" | tail -n +2) <(git -C "$WORKTREE" show "$new:$SPEC" | tail -n +2) &&
    die "Spec is unchanged on $TARGET since $old"
  local headers
  headers="$(git -C "$MAIN" show "$new:$SPEC" | awk '/^## / {section=1} !section && /^(Brief|Issue):/ {print}')"
  [ "$headers" = "Issue: \`$SOURCE_REF\`" ] || die "revision changes the issue source"
  if ! worktree_clean; then
    git -C "$WORKTREE" add -A
    git -C "$WORKTREE" commit -q -m "wip: checkpoint before Spec revision"
  fi
  rm -f "$stamp"
  rebase_onto_target
  sed -i.bak "s/^SPEC_SHA=.*/SPEC_SHA=$new/" "$ENV_FILE" && rm "$ENV_FILE.bak"
  if [ "$(spec_status "$spec_file")" = completed ]; then
    title="$(spec_title "$spec_file")"
    set_spec_status "$spec_file" implementing || die "the Spec's status move was refused"
    commit_paths "docs: reopen $title spec after its revision" "$SPEC"
  fi
  log info "Spec revised: $old..$new"
  echo "$old $new"
  git -C "$WORKTREE" --no-pager diff "$old" "$new" -- "$SPEC"
}

case "$cmd" in
  land) do_land "$@" ;;
  rebase) do_rebase ;;
  validate) do_validate "" "$@" ;;
  merge) do_merge ;;
  ff) do_ff ;;
  docs-only)
    changed="$(target_changes)"
    [ -n "$changed" ] || exit 1
    only_docs "$changed"
    ;;
  respec) do_respec ;;
  *) die "usage: merge.sh <env-file> <land|rebase|validate|merge|ff|docs-only|respec> [<command> [args...]]" ;;
esac
