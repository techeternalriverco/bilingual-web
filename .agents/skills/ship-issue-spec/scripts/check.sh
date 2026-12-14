#!/usr/bin/env bash
# Usage: check.sh <spec-path> <issue-url>
# Print tab-separated spec, target, source, implement agent/model, Ticket dir,
# review agent/model, and the validated issue body as a JSON string.
# Exit 1 before launch on any failed precondition.
set -euo pipefail

die() {
  printf 'ship-issue-spec check: %s\n' "$*" >&2
  exit 1
}

# The repo this skill is installed in: <repo>/.agents/skills/ship-issue-spec/scripts.
repo="$(cd "$(dirname "$0")/../../../.." && pwd)"

# Print a path relative to the repo root, resolving it against the root first.
rel() {
  local p="$1" dir
  case "$p" in /*) ;; *) p="$repo/$p" ;; esac
  dir="$(cd "$(dirname "$p")" 2>/dev/null && pwd)" || die "no such directory: $(dirname "$p")"
  p="$dir/$(basename "$p")"
  printf '%s\n' "${p#"$repo"/}"
}

[ "$#" = 2 ] || die "usage: check.sh <spec-path> <issue-url>"
spec="$(rel "$1")"
source_ref="$2"
case "$spec" in specs/*|*/specs/*) ;; *) die "spec must live under a specs/ directory: $spec" ;; esac

# Per-repo settings live in SETTINGS.conf at the repo root, outside the skill, so every
# repo's copy stays identical. It is read as key=value, never sourced.
conf="$repo/SETTINGS.conf"
[ -f "$conf" ] || die "no $conf; set target= there"
target="$(sed -nE 's/^target=([A-Za-z0-9._\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$target" ] || die "no target= in $conf"
# The implement stage runs on implement_agent (pi, claude, or antigravity; default pi).
# implement_model is "<model>" with an optional ":<effort>" (for pi, "<provider>/<id>[:<thinking>]").
implement_agent="$(sed -nE 's/^implement_agent=([a-z]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
implement_agent="${implement_agent:-pi}"
case "$implement_agent" in pi|claude|antigravity) ;; *) die "implement_agent must be pi, claude, or antigravity in $conf" ;; esac
implement_model="$(sed -nE 's/^implement_model=([A-Za-z0-9._:\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
implement_model="${implement_model:-openai-codex/gpt-6.1-sol:high}"
# The review stage runs on review_agent (antigravity, claude, or pi; default antigravity).
# review_model is required: "<model>" with an optional ":<effort>" (e.g. gemini-4-neon:medium).
review_agent="$(sed -nE 's/^review_agent=([a-z]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
review_agent="${review_agent:-antigravity}"
case "$review_agent" in pi|claude|antigravity) ;; *) die "review_agent must be pi, claude, or antigravity in $conf" ;; esac
review_model="$(sed -nE 's/^review_model=([A-Za-z0-9._:\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$review_model" ] || die "no review_model= in $conf"
git -C "$repo" show-ref --verify --quiet "refs/heads/$target" || die "ship branch '$target' does not exist"
[ "$(git -C "$repo" branch --show-current)" = "$target" ] || die "main checkout must be on '$target'"

git -C "$repo" cat-file -e "HEAD:$spec" 2>/dev/null || die "spec is not committed on $target: $spec"
[ -z "$(git -C "$repo" status --porcelain -- "$spec")" ] || die "spec has uncommitted changes: $spec"
[ "$(git -C "$repo" show "HEAD:$spec" | head -n1)" = "Status: planned" ] || die "spec status must be planned; write its Tickets with to-tickets first"
# The Firstmate wrote the Tickets before launch, where to-tickets puts them:
# todos/<date>/<spec file name>/ beside the Spec's specs/ directory.
case "$spec" in */specs/*) prefix="${spec%%specs/*}" ;; *) prefix="" ;; esac
name="$(basename "$spec" .md)"
todo_dir=""
for d in "$repo/${prefix}todos"/*/"$name"; do
  if [ -d "$d" ]; then todo_dir="${d#"$repo"/}"; fi
done
[ -n "$todo_dir" ] || die "no Ticket folder for this spec: ${prefix}todos/<date>/$name"
compgen -G "$repo/$todo_dir/[0-9][0-9]-*.md" >/dev/null || die "no Tickets in $todo_dir"
[ -z "$(git -C "$repo" status --porcelain -- "$todo_dir")" ] || die "tickets have uncommitted changes: $todo_dir"
headers="$(awk '/^## / {exit} /^(Brief|Issue):/ {print}' "$repo/$spec")"
[[ "$source_ref" =~ ^https://github\.com/([A-Za-z0-9-]+/[A-Za-z0-9_.-]+)/issues/([1-9][0-9]*)$ ]] || die "invalid issue URL"
repository="${BASH_REMATCH[1]}"; number="${BASH_REMATCH[2]}"
[ "$headers" = "Issue: \`$source_ref\`" ] || die "Spec issue header does not match $source_ref"
origin="$(git -C "$repo" remote get-url origin)" || die "missing origin"
case "${origin%.git}" in
  "https://github.com/$repository"|"git@github.com:$repository"|"ssh://git@github.com/$repository") ;;
  *) die "issue does not belong to checkout origin" ;;
esac
body="$(gh api --hostname github.com "repos/$repository/issues/$number" |
  jq -ce --arg url "$source_ref" 'select(.html_url == $url and (has("pull_request") | not)
    and .state == "open" and any(.labels[]; .name == "firstmate:doing"))
    | .body | select(type == "string" and length > 0)')" || die "expected a readable open issue labeled firstmate:doing"

printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\t%s' "$spec" "$target" "$source_ref" "$implement_agent" "$implement_model" "$todo_dir" "$review_agent" "$review_model"
printf '\t%s' "$body"
printf '\n'
