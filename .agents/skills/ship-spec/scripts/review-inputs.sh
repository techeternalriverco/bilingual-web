#!/usr/bin/env bash
# Print what the Review worker passes to code-review:
#   Fixed point: $SPEC_SHA
#   Spec: the Spec's absolute path in the worktree
#   Rule sources: tdd's SKILL.md, references/tests.md, and references/mocking.md,
#     plus references/web.md when tdd's project-kind.sh says the changed files
#     belong to a React web app; one absolute path per line
#   New end-to-end tests: what tdd's new-e2e-tests.sh prints, one per line, or
#     "none"
# Changes nothing.
# Usage: review-inputs.sh <env-file>
# Exit codes: 0 printed; 1 usage, or a tdd script failed.
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"
tdd="$SKILLS_DIR/tdd"
cd "$WORKTREE"

changed="$(git diff --name-only "$SPEC_SHA...HEAD")" || die "cannot diff $SPEC_SHA...HEAD in $WORKTREE"
kind=other
if [ -n "$changed" ]; then
  # Paths are one per line; a path with a space stays whole.
  kind="$(printf '%s\n' "$changed" | tr '\n' '\0' | xargs -0 bash "$tdd/scripts/project-kind.sh")" || die "project-kind.sh failed"
fi
e2e="$(bash "$tdd/scripts/new-e2e-tests.sh" "$SPEC_SHA")" || die "new-e2e-tests.sh failed"
[ "$e2e" != "No new end-to-end tests" ] || e2e=none

printf 'Fixed point: %s\n' "$SPEC_SHA"
printf 'Spec: %s\n' "$WORKTREE/$SPEC"
printf 'Rule sources:\n%s\n%s\n%s\n' "$tdd/SKILL.md" "$tdd/references/tests.md" "$tdd/references/mocking.md"
[ "$kind" != react-web ] || printf '%s\n' "$tdd/references/web.md"
printf 'New end-to-end tests:\n%s\n' "$e2e"
