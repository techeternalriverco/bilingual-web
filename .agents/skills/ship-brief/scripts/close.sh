#!/usr/bin/env bash
# Close a delivered Brief: push the ship branch (target= in SETTINGS.conf) to
# origin, then set the Brief done or partial with the pushed sha. It pushes
# that one branch and nothing else, never with force.
# Exits 1, with the Brief still doing, when the main checkout is not on the
# ship branch or the push is rejected.
# Usage: close.sh <brief> <done|partial>
set -euo pipefail
source "$(dirname "$0")/lib.sh"

[ -n "${1:-}" ] || die "usage: close.sh <brief> <done|partial>"
note="$(brief_path "$1")" state="${2:-}"
case "$state" in done | partial) ;; *) die "usage: close.sh <brief> <done|partial>" ;; esac
[ "$(props "$note" | jq -r '.status // ""')" = doing ] || die "only a doing Brief can be closed: $note"

target="$(sed -nE 's/^target=([A-Za-z0-9._\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$target" ] || die "no target= in $conf"
branch="$(git -C "$repo" branch --show-current)"
[ "$branch" = "$target" ] || die "the main checkout is on '${branch:-no branch}', not the ship branch '$target'"

sha="$(git -C "$repo" rev-parse HEAD)"
out="$(git -C "$repo" push origin "refs/heads/$target:refs/heads/$target" 2>&1)" ||
  die "the push of $target was rejected; the Brief stays doing:"$'\n'"$out"
pushed="$(git -C "$repo" ls-remote origin "refs/heads/$target" | cut -f1)"
[ "$pushed" = "$sha" ] || die "origin/$target is at ${pushed:-nothing}, not the pushed $sha; the Brief stays doing"

exec "$(dirname "$0")/set-status.sh" "$1" "$state" "$sha"
