#!/usr/bin/env bash
# Print the path for a new Spec: <specs-dir>/YYYY-MM-DD/<slug>.md under today's
# date, where <slug> is the title in kebab-case, starting with a letter, at most
# 24 characters. Creates the date folder, not the file. Fails when the path is
# taken: pick a more distinct title.
# Usage: new-spec.sh <specs-dir> <title>
set -uo pipefail

dir="${1:-}" title="${2:-}"
[ -n "$dir" ] && [ -n "$title" ] || { echo "usage: new-spec.sh <specs-dir> <title>" >&2; exit 2; }
case "$(basename "$dir")" in specs) ;; *) echo "new-spec: the directory must be named specs: $dir" >&2; exit 1 ;; esac

slug="$(printf '%s' "$title" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g')"
[[ "$slug" =~ ^[a-z] ]] || slug="s-$slug"
slug="$(printf '%s' "$slug" | cut -c1-24 | sed -E 's/-+$//')"
[ "$slug" != "s" ] && [ -n "$slug" ] || { echo "new-spec: the title has no letters or digits: $title" >&2; exit 1; }

path="$dir/$(date +%F)/$slug.md"
[ ! -e "$path" ] || { echo "new-spec: already exists: $path" >&2; exit 1; }
mkdir -p "$(dirname "$path")" || exit 1
printf '%s\n' "$path"
