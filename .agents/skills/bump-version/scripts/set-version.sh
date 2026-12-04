#!/usr/bin/env bash
# Raise one number of a component's version and write it.
# The version file is a package.json (its "version" field) or a plain file
# holding one X.Y.Z line. For a package.json, a package-lock.json beside it
# gets the same new version, so the two never drift. Nothing else in either
# file changes.
# Prints "<old> <new>", then one line per file it wrote.
# Usage: set-version.sh <version-file> <major|minor|patch>
set -uo pipefail

die() { printf 'set-version: %s\n' "$*" >&2; exit 1; }

file="${1:-}" part="${2:-}"
[ -n "$file" ] && [ -n "$part" ] || { echo "usage: set-version.sh <version-file> <major|minor|patch>" >&2; exit 2; }
[ -f "$file" ] || die "no such version file: $file"
case "$part" in major|minor|patch) ;; *) die "bump must be major, minor, or patch, not '$part'" ;; esac

is_pkg=0
[ "$(basename "$file")" = package.json ] && is_pkg=1
if [ "$is_pkg" -eq 1 ]; then
  old="$(jq -r '.version // empty' "$file" 2>/dev/null)"
else
  old="$(sed -n 1p "$file" | tr -d '[:space:]')"
fi
[[ "$old" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || die "no X.Y.Z version in $file: '${old}'"
major="${BASH_REMATCH[1]}" minor="${BASH_REMATCH[2]}" patch="${BASH_REMATCH[3]}"
case "$part" in
  major) new="$((major + 1)).0.0" ;;
  minor) new="$major.$((minor + 1)).0" ;;
  patch) new="$major.$minor.$((patch + 1))" ;;
esac

backup="$(mktemp)" lock_backup=""
trap 'rm -f "$backup" ${lock_backup:+"$lock_backup"}' EXIT
cp "$file" "$backup"
written=("$file")

if [ "$is_pkg" -eq 0 ]; then
  printf '%s\n' "$new" >"$file"
else
  # Rewrite only the first top-level "version" line, keeping the file's formatting.
  NEW="$new" perl -pi -e 'if (!$done && s/^(\s*"version"\s*:\s*")[^"]*(")/$1$ENV{NEW}$2/) { $done = 1 }' "$file"
  if [ "$(jq -r '.version // empty' "$file" 2>/dev/null)" != "$new" ]; then
    cp "$backup" "$file"
    die "could not set the version in $file; set it by hand"
  fi
  lock="$(dirname "$file")/package-lock.json"
  if [ -f "$lock" ]; then
    lock_backup="$(mktemp)"
    cp "$lock" "$lock_backup"
    # The lock file holds the version twice: at the top, and in the root package entry.
    NEW="$new" perl -pi -e '
      if (!$top && /^  "version"\s*:/) { s/("version"\s*:\s*")[^"]*(")/$1$ENV{NEW}$2/; $top = 1 }
      elsif (!$root && /^    ""\s*:\s*\{/) { $root = 1 }
      elsif ($root == 1 && /^      "version"\s*:/) { s/("version"\s*:\s*")[^"]*(")/$1$ENV{NEW}$2/; $root = 2 }
    ' "$lock"
    if [ "$(jq -r '[.version // "", (.packages[""].version // .version // "")] | unique | join(",")' "$lock" 2>/dev/null)" != "$new" ]; then
      cp "$lock_backup" "$lock"
      cp "$backup" "$file"
      die "could not set the version in $lock; nothing was changed"
    fi
    written+=("$lock")
  fi
fi

printf '%s %s\n' "$old" "$new"
printf '%s\n' "${written[@]}"
