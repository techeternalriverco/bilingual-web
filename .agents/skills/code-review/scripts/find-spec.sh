#!/usr/bin/env bash
# List where the spec for <fixed-point>...HEAD may be. It only finds
# candidates; you choose. Prints one line per candidate:
#   "spec\t<path>\tchanged in this range"   a file under a specs/ folder the diff touches
#   "spec\t<path>\tmatches the branch name" a file under a specs/ folder named like the branch
#   "issue\t<reference>"                    an issue reference in a commit message
# Prints "none" when it finds nothing. Changes nothing.
# Usage: find-spec.sh <fixed-point>   (run inside the repo)
set -uo pipefail

die() { printf 'find-spec: %s\n' "$*" >&2; exit 1; }

point="${1:-}"
[ -n "$point" ] || { echo "usage: find-spec.sh <fixed-point>" >&2; exit 2; }
repo="$(git rev-parse --show-toplevel 2>/dev/null)" || die "not inside a git repo"
git rev-parse --verify --quiet "$point^{commit}" >/dev/null || die "the fixed point does not resolve: $point"

found=0
seen=$'\n'
while IFS= read -r path; do
  case "$path" in specs/*.md|*/specs/*.md) ;; *) continue ;; esac
  [ -f "$repo/$path" ] || continue
  printf 'spec\t%s\tchanged in this range\n' "$path"
  seen="$seen$path"$'\n'
  found=1
done < <(git diff --name-only "$point...HEAD")

# The last part of the branch name, such as "ship/add-login" -> "add-login".
branch="$(git branch --show-current)"
tail="${branch##*/}"
if [ -n "$tail" ]; then
  while IFS= read -r path; do
    [ -n "$path" ] || continue
    case "$seen" in *$'\n'"$path"$'\n'*) continue ;; esac
    name="$(basename "$path" .md)"
    # One name must begin with the other: a branch name may be a cut-down Spec
    # name. Names under 5 characters, such as "dev", match too much to count.
    if [ "${#tail}" -lt 5 ] || [ "${#name}" -lt 5 ]; then continue; fi
    case "$name" in "$tail"*) ;; *) case "$tail" in "$name"*) ;; *) continue ;; esac ;; esac
    printf 'spec\t%s\tmatches the branch name\n' "$path"
    found=1
  done < <(git -C "$repo" ls-files -- 'specs/*.md' '*/specs/*.md')
fi

while IFS= read -r ref; do
  [ -n "$ref" ] || continue
  printf 'issue\t%s\n' "$ref"
  found=1
done < <(git log --format='%s%n%b' "$point..HEAD" | grep -oE '(#|!)[0-9]+' | sort -u)

[ "$found" -eq 1 ] || echo none
