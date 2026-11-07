#!/usr/bin/env bash
# Usage: merge.sh <env-file> <rebase|merge|ff|docs-only|respec>
# rebase: rebase the branch onto the target; exit 2 on conflict (aborted).
# merge: merge the rebased branch into the main checkout with --no-ff so the
#   Spec forms one group in history, then fast-forward the branch to the merge
#   commit so later commits on it stay linear.
# ff: fast-forward the main checkout to the branch (for commits made after merge).
# merge and ff exit 3 if the main checkout is dirty or off target, 4 if the
# branch is not a fast-forward of the target (another merge landed), and 5 if
# the Spec on the branch differs from $SPEC_SHA anywhere but its status line.
# docs-only: exit 0 if every commit the target gained since the branch's base
#   touches only files under a specs/ or briefs/ folder (another Spec or Brief
#   was written while this one ran), so an exit 4 can be retried without
#   asking; exit 1 otherwise.
# respec: after the Firstmate revised the Spec on the target, rebase the branch onto
#   it and move SPEC_SHA in the env file to the target's tip; prints
#   "<old-sha> <new-sha>". Exit 2 on conflict (aborted), 1 if the Spec is unchanged.
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"

check_main() {
  [ "$(git -C "$MAIN" branch --show-current)" = "$TARGET" ] || exit 3
  [ -z "$(git -C "$MAIN" status --porcelain)" ] || exit 3
  # Only merge what was validated: the branch must already contain the target.
  git -C "$MAIN" merge-base --is-ancestor "$TARGET" "$BRANCH" || exit 4
  # The Spec is read-only for the pipeline apart from its status line.
  cmp -s <(git -C "$MAIN" show "$SPEC_SHA:$SPEC" | tail -n +2) \
    <(git -C "$MAIN" show "$BRANCH:$SPEC" | tail -n +2) || exit 5
}

case "${2:-}" in
  rebase)
    cd "$WORKTREE"
    [ -z "$(git status --porcelain)" ] || die "worktree has uncommitted changes"
    if ! git rebase "$TARGET"; then
      git rebase --abort
      exit 2
    fi
    ;;
  merge)
    check_main
    title="$(git -C "$MAIN" show "$BRANCH:$SPEC" | sed -n 's/^# //p' | head -n1)"
    git -C "$MAIN" merge --no-ff -m "Merge $BRANCH: ${title:-$SLUG}" -m "Spec: $SPEC" "$BRANCH" || exit 4
    git -C "$WORKTREE" merge --ff-only "$TARGET" || exit 4
    ;;
  ff)
    check_main
    git -C "$MAIN" merge --ff-only "$BRANCH" || exit 4
    ;;
  docs-only)
    base="$(git -C "$MAIN" merge-base "$TARGET" "$BRANCH")"
    changed="$(git -C "$MAIN" diff --name-only "$base" "$TARGET")"
    [ -n "$changed" ] || exit 1
    ! grep -qvE '(^|/)(specs|briefs)/' <<<"$changed"
    ;;
  respec)
    cd "$WORKTREE"
    [ -z "$(git status --porcelain)" ] || die "worktree has uncommitted changes"
    new="$(git rev-parse "$TARGET")"
    cmp -s <(git show "$SPEC_SHA:$SPEC" | tail -n +2) <(git show "$new:$SPEC" | tail -n +2) &&
      die "Spec is unchanged on $TARGET since $SPEC_SHA"
    if ! git rebase "$TARGET"; then
      git rebase --abort
      exit 2
    fi
    sed -i.bak "s/^SPEC_SHA=.*/SPEC_SHA=$new/" "$ENV_FILE" && rm "$ENV_FILE.bak"
    echo "$SPEC_SHA $new"
    ;;
  *) die "usage: merge.sh <env-file> <rebase|merge|ff|docs-only|respec>" ;;
esac
