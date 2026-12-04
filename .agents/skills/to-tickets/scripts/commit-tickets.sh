#!/usr/bin/env bash
# Commit a verified Ticket sequence and, when given, its planned source Spec.
# Refuses the repo's default branch, a sequence that fails verify-tickets.sh,
# and a Spec that is not planned. Commits only these paths and leaves every
# other staged or unstaged change as it was. Prints the commit hash.
# Usage: commit-tickets.sh <ticket-dir> [spec-path]
set -uo pipefail

die() { printf 'commit-tickets: %s\n' "$*" >&2; exit 1; }

dir="${1:-}" spec="${2:-}"
[ -n "$dir" ] || { echo "usage: commit-tickets.sh <ticket-dir> [spec-path]" >&2; exit 2; }
[ -d "$dir" ] || die "no such directory: $dir"

repo="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)" || die "not inside a git repo: $dir"
branch="$(git -C "$repo" branch --show-current)"
[ -n "$branch" ] || die "HEAD is detached; check out a branch first"
default="$(git -C "$repo" symbolic-ref --quiet --short refs/remotes/origin/HEAD 2>/dev/null)"
default="${default#origin/}"
if [ -n "$default" ]; then
  [ "$branch" != "$default" ] || die "refusing to commit on the default branch '$branch'"
else
  case "$branch" in main|master) die "refusing to commit on the default branch '$branch'" ;; esac
fi

"$(dirname "$0")/verify-tickets.sh" "$dir" ${spec:+"$spec"} >/dev/null || {
  "$(dirname "$0")/verify-tickets.sh" "$dir" ${spec:+"$spec"} >&2
  die "the Tickets do not pass verify-tickets.sh"
}

paths=("$dir")
if [ -n "$spec" ]; then
  [ "$(sed -n 1p "$spec")" = "Status: planned" ] || die "spec status must be planned; run advance-spec.sh first: $spec"
  paths+=("$spec")
fi

# Absolute paths, so git -C works from any current directory.
abs=()
for p in "${paths[@]}"; do
  abs+=("$(cd "$(dirname "$p")" && pwd -P)/$(basename "$p")")
done
git -C "$repo" add -- "${abs[@]}" || die "git add failed"
slug="$(basename "$dir")"
git -C "$repo" commit --quiet -m "docs: add tickets for $slug" -- "${abs[@]}" || die "git commit failed"
git -C "$repo" rev-parse --short HEAD
