#!/usr/bin/env bash
# Commit a release: for each version file given, the file itself, the
# package-lock.json beside a package.json when it changed, and the
# CHANGELOG.md beside it. Commits only those paths, as
# "chore(release): <component> X.Y.Z[, <component> X.Y.Z]", where a component
# is its version file's directory. Every other staged or unstaged change stays
# as it was. Refuses a version file that did not change, and a changelog with
# no entry for the new version. Does not push. Prints the commit hash.
# Usage: commit-release.sh <version-file>...   (run inside the repo)
set -uo pipefail

die() { printf 'commit-release: %s\n' "$*" >&2; exit 1; }

[ "$#" -gt 0 ] || { echo "usage: commit-release.sh <version-file>..." >&2; exit 2; }
repo="$(git rev-parse --show-toplevel 2>/dev/null)" || die "not inside a git repo"

paths=() parts=()
for file in "$@"; do
  [ -f "$file" ] || die "no such version file: $file"
  abs="$(cd "$(dirname "$file")" && pwd -P)/$(basename "$file")"
  rel="${abs#"$(cd "$repo" && pwd -P)"/}"
  [ "$rel" != "$abs" ] || die "not inside this repo: $file"
  if [ "$(basename "$rel")" = package.json ]; then
    version="$(jq -r '.version // empty' "$abs" 2>/dev/null)"
  else
    version="$(sed -n 1p "$abs" | tr -d '[:space:]')"
  fi
  [[ "$version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || die "no X.Y.Z version in $rel: '${version}'"
  [ -n "$(git -C "$repo" status --porcelain -- "$rel")" ] || die "the version in $rel did not change; run set-version.sh first"
  dir="$(dirname "$rel")"
  log="$dir/CHANGELOG.md"
  [ -f "$repo/$log" ] && grep -qF "## [$version]" "$repo/$log" || die "$log has no release $version; run add-release.sh first"
  paths+=("$rel" "$log")
  lock="$dir/package-lock.json"
  if [ "$(basename "$rel")" = package.json ] && [ -n "$(git -C "$repo" status --porcelain -- "$lock")" ]; then
    paths+=("$lock")
  fi
  parts+=("$dir $version")
done

message="chore(release): ${parts[0]}"
i=1
while [ "$i" -lt "${#parts[@]}" ]; do
  message="$message, ${parts[$i]}"
  i=$((i + 1))
done

git -C "$repo" add -- "${paths[@]}" || die "git add failed"
git -C "$repo" commit --quiet -m "$message" -- "${paths[@]}" || die "git commit failed"
git -C "$repo" rev-parse --short HEAD
