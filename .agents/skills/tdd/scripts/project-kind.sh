#!/usr/bin/env bash
# Say whether the code at the given paths belongs to a React web app, so you
# know whether references/web.md applies. For each path it finds the nearest
# package.json at or above it, inside the repo, and looks for "react" among
# its dependencies. Prints "react-web" when any path has one, else "other".
# With no path it checks the current directory. Changes nothing.
# Usage: project-kind.sh [<path>...]
set -uo pipefail

[ "$#" -gt 0 ] || set -- .
top="$(git rev-parse --show-toplevel 2>/dev/null || true)"

for path in "$@"; do
  # A deleted or not yet written file still has a place: start from its folder.
  dir="$path"
  while [ ! -d "$dir" ]; do
    next="$(dirname "$dir")"
    if [ "$next" = "$dir" ]; then break; fi
    dir="$next"
  done
  dir="$(cd "$dir" 2>/dev/null && pwd -P)" || continue
  while :; do
    if [ -f "$dir/package.json" ]; then
      if jq -e '[.dependencies, .devDependencies, .peerDependencies] | map(select(. != null) | has("react")) | any' "$dir/package.json" >/dev/null 2>&1; then
        echo react-web
        exit 0
      fi
      break
    fi
    if [ "$dir" = "$top" ] || [ "$dir" = / ]; then break; fi
    dir="$(dirname "$dir")"
  done
done
echo other
