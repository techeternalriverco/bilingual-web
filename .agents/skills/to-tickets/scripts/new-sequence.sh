#!/usr/bin/env bash
# Print the folder for a new Ticket sequence whose source is not a Spec:
# <todos-dir>/YYYY-MM-DD/<slug> under today's date, where <slug> is the topic
# in kebab-case, starting with a letter, at most 24 characters. Creates
# nothing. Fails when a sequence with that slug already exists: pick a more
# distinct topic. For a Spec, use check-source.sh instead.
# Usage: new-sequence.sh <todos-dir> <topic>
set -uo pipefail

dir="${1:-}" topic="${2:-}"
[ -n "$dir" ] && [ -n "$topic" ] || { echo "usage: new-sequence.sh <todos-dir> <topic>" >&2; exit 2; }
case "$(basename "$dir")" in todos) ;; *) echo "new-sequence: the directory must be named todos: $dir" >&2; exit 1 ;; esac

slug="$(printf '%s' "$topic" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g')"
[[ "$slug" =~ ^[a-z] ]] || slug="s-$slug"
slug="$(printf '%s' "$slug" | cut -c1-24 | sed -E 's/-+$//')"
[ "$slug" != "s" ] && [ -n "$slug" ] || { echo "new-sequence: the topic has no letters or digits: $topic" >&2; exit 1; }

for existing in "$dir"/*/"$slug"; do
  if [ -d "$existing" ]; then
    echo "new-sequence: a Ticket sequence already exists: $existing" >&2
    exit 1
  fi
done
printf '%s/%s/%s\n' "${dir%/}" "$(date +%F)" "$slug"
