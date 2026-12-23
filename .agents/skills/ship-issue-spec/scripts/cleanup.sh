#!/usr/bin/env bash
# Remove the Spec's worktree and branch after a verified merge. The Firstmate
# runs it from the main checkout once the Review worker reported the merge.
# Usage: cleanup.sh <env-file>
# Exit codes: 0 removed and logged done; 1 the branch is not merged into the
# target, or Orca failed (reason on stderr).
source "$(dirname "$0")/lib.sh"
require_orca
load_env "${1:-}"
cd "$MAIN"

git merge-base --is-ancestor "$BRANCH" "$TARGET" || die "$BRANCH is not merged into $TARGET"
if [ -d "$WORKTREE" ]; then
  for dispatch in "${IMPLEMENT_DISPATCH:-}" "${REVIEW_DISPATCH:-}"; do
    [ -n "$dispatch" ] || continue
    "$ORCA" orchestration worker-stop --environment local --dispatch "$dispatch" --json >/dev/null 2>&1 || true
  done
  attempts="${CLEANUP_RETRY_ATTEMPTS:-5}"
  delay="${CLEANUP_RETRY_DELAY:-3}"
  attempt=1
  while :; do
    if out="$("$ORCA" worktree rm --environment local --worktree "path:$WORKTREE" --delete-branch --json 2>&1)"; then
      break
    fi
    if [ "$attempt" -lt "$attempts" ] && printf '%s' "$out" | grep -q 'worktree_structured_session_teardown_refused'; then
      attempt=$((attempt + 1))
      sleep "$delay"
      continue
    fi
    die "orca worktree rm failed for $WORKTREE: $out"
  done
fi
# Orca deletes the branch with the worktree; a branch left behind is deleted
# the safe way, which refuses an unmerged one.
! git show-ref --verify --quiet "refs/heads/$BRANCH" || git branch -d "$BRANCH"
log done "Merged into $TARGET at $(git rev-parse --short "$TARGET"); worktree and branch removed"
