#!/usr/bin/env bash
# Commit Specs on the ship branch, one commit each: "docs: add <title> spec"
# for a new Spec, "docs: revise <title> spec" for one already committed.
# <title> is the Spec's first "# " heading.
# Refuses, committing nothing, unless the main checkout is on the ship branch
# (target= in SETTINGS.conf), every path is a changed Spec under a specs/
# folder, and nothing else in the checkout is changed.
# Usage: commit-specs.sh <spec-path>...   (in the order to commit them)
set -euo pipefail
source "$(dirname "$0")/lib.sh"

[ "$#" -ge 1 ] || die "usage: commit-specs.sh <spec-path>..."
target="$(sed -nE 's/^target=([A-Za-z0-9._\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$target" ] || die "no target= in $conf"
branch="$(git -C "$repo" branch --show-current)"
[ "$branch" = "$target" ] || die "the main checkout is on '${branch:-no branch}', not the ship branch '$target'"

root="$(cd "$repo" && pwd -P)"
specs=()
for arg in "$@"; do
  case "$arg" in /*) path="$arg" ;; *) path="$repo/$arg" ;; esac
  [ -f "$path" ] || die "no such Spec: $arg"
  path="$(cd "$(dirname "$path")" && pwd -P)/$(basename "$path")"
  rel="${path#"$root"/}"
  case "$rel" in specs/*.md | */specs/*.md) ;; *) die "not a Spec under a specs/ folder: $arg" ;; esac
  [ -n "$(git -C "$repo" status --porcelain --untracked-files=all -- "$rel")" ] || die "nothing to commit for $rel"
  grep -qm1 '^# ' "$path" || die "$rel has no '# ' title"
  specs+=("$rel")
done

# Every changed path must be one of the Specs given.
other="$(git -C "$repo" status --porcelain --untracked-files=all | cut -c4- | grep -vxF -f <(printf '%s\n' "${specs[@]}") | head -n5 || true)"
[ -z "$other" ] || die "the checkout has changes that are not these Specs:"$'\n'"$other"

for rel in "${specs[@]}"; do
  title="$(sed -n 's/^# //p' "$repo/$rel" | head -n1)"
  if git -C "$repo" cat-file -e "HEAD:$rel" 2>/dev/null; then verb=revise; else verb=add; fi
  git -C "$repo" add -- "$rel"
  git -C "$repo" commit -q -m "docs: $verb $title spec" -- "$rel"
  printf '%s\t%s\tdocs: %s %s spec\n' "$(git -C "$repo" rev-parse --short HEAD)" "$rel" "$verb" "$title"
done
