#!/usr/bin/env bash
# Check that a Spec can ship, and print
# "<spec>\t<target>\t<brief>\t<implement-agent>\t<implement-model>\t<firstmate>\t<todo-dir>":
# the Spec's path from the repo root, the ship branch, the Brief's absolute path
# in the laboratory vault, the agent kind and model that implement the Tickets,
# the Firstmate's Herdr agent name (owner= from SETTINGS.conf, lowercased), and
# the Spec's Ticket folder from the repo root.
# Internal to ship-spec-auto: launch.sh runs it before creating anything.
# Usage: check.sh <spec-path> <brief-path>   (Spec relative to the repo root or
# absolute; Brief absolute, briefs/<project>/<Title>.md in the vault)
set -euo pipefail

die() {
  printf 'ship-spec-auto check: %s\n' "$*" >&2
  exit 1
}

# The repo this skill is installed in: <repo>/.agents/skills/ship-spec-auto/scripts.
repo="$(cd "$(dirname "$0")/../../../.." && pwd)"

# Print a path relative to the repo root, resolving it against the root first.
rel() {
  local p="$1" dir
  case "$p" in /*) ;; *) p="$repo/$p" ;; esac
  dir="$(cd "$(dirname "$p")" 2>/dev/null && pwd)" || die "no such directory: $(dirname "$p")"
  p="$dir/$(basename "$p")"
  printf '%s\n' "${p#"$repo"/}"
}

[ -n "${1:-}" ] && [ -n "${2:-}" ] || die "usage: check.sh <spec-path> <brief-path>"
spec="$(rel "$1")"
brief="$2"
case "$spec" in specs/*|*/specs/*) ;; *) die "spec must live under a specs/ directory: $spec" ;; esac

# Per-repo settings live in SETTINGS.conf at the repo root, outside the skill, so every
# repo's copy stays identical. It is read as key=value, never sourced.
conf="$repo/SETTINGS.conf"
[ -f "$conf" ] || die "no $conf; set target= there"
target="$(sed -nE 's/^target=([A-Za-z0-9._\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$target" ] || die "no target= in $conf"
# The Brief is a note in the laboratory vault, briefs/<project>/<Title>.md,
# where <project> is project= here. ship-queued-briefs sets it to doing when it
# starts the Brief; its body is final from the moment it was released.
project="$(sed -nE 's/^project=([A-Za-z0-9._-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$project" ] || die "no project= in $conf"
owner="$(sed -nE 's/^owner=([^[:space:]]*)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$owner" ] || die "no owner= in $conf"
[[ "$owner" =~ ^[A-Za-z][A-Za-z0-9_-]{0,31}$ ]] || die "owner= in $conf must start with a letter and hold only letters, digits, - or _, at most 32: $owner"
firstmate="$(printf '%s' "$owner" | tr '[:upper:]' '[:lower:]')"
case "$brief" in /*/briefs/"$project"/*.md) ;; *) die "brief must be an absolute path to briefs/$project/<Title>.md in the laboratory vault: $brief" ;; esac
[ -f "$brief" ] || die "no such brief: $brief"
# The implement stage runs on implement_agent (pi or claude, default pi).
# implement_model is passed to pi as --model; claude ignores it.
implement_agent="$(sed -nE 's/^implement_agent=([a-z]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
implement_agent="${implement_agent:-pi}"
case "$implement_agent" in pi|claude) ;; *) die "implement_agent must be pi or claude in $conf" ;; esac
implement_model="$(sed -nE 's/^implement_model=([A-Za-z0-9._:\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
implement_model="${implement_model:-openai-codex/gpt-6.1-sol:high}"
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
# The status line of the Brief's frontmatter, read from the file so the check
# does not need the Obsidian app.
status="$(awk 'NR == 1 && $0 == "---" { f = 1; next } f && $0 == "---" { exit } f && /^status:/ { sub(/^status:[[:space:]]*/, ""); print; exit }' "$brief")"
[ "$status" = doing ] || die "brief status must be doing, not '${status:-empty}': $brief"

printf '%s\t%s\t%s\t%s\t%s\t%s\t%s\n' "$spec" "$target" "$brief" "$implement_agent" "$implement_model" "$firstmate" "$todo_dir"
