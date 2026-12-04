#!/usr/bin/env bash
# Check a fixed point and print what a review of <fixed-point>...HEAD covers:
# the resolved commit, the diff command, the commits, the changed files, and
# whether the working tree holds changes the review will not see.
# Fails when the fixed point does not resolve or the diff is empty.
# Changes nothing.
# Usage: review-range.sh <fixed-point>   (run inside the repo)
set -uo pipefail

die() { printf 'review-range: %s\n' "$*" >&2; exit 1; }

point="${1:-}"
[ -n "$point" ] || { echo "usage: review-range.sh <fixed-point>" >&2; exit 2; }
git rev-parse --show-toplevel >/dev/null 2>&1 || die "not inside a git repo"
sha="$(git rev-parse --verify --quiet "$point^{commit}")" || die "the fixed point does not resolve: $point"
base="$(git merge-base "$sha" HEAD)" || die "no common ancestor between $point and HEAD"
files="$(git diff --name-only "$point...HEAD")"
[ -n "$files" ] || die "the diff is empty: nothing committed since $point"

printf 'Fixed point: %s (%s)\n' "$point" "$(git rev-parse --short "$sha")"
printf 'Merge base: %s\n' "$(git rev-parse --short "$base")"
printf 'Diff command: git diff %s...HEAD\n' "$point"
printf 'Commits:\n'
git log --oneline "$point..HEAD" | sed 's/^/  /'
printf 'Changed files:\n'
printf '%s\n' "$files" | sed 's/^/  /'
dirty="$(git status --porcelain)"
if [ -n "$dirty" ]; then
  printf 'Uncommitted changes (not in this review):\n'
  printf '%s\n' "$dirty" | sed 's/^/  /'
else
  printf 'Uncommitted changes: none\n'
fi
