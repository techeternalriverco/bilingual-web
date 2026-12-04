#!/usr/bin/env bash
# List the end-to-end tests a change added, so they can be held against what
# was asked for. An end-to-end file is one inside a folder named e2e, or whose
# name holds ".e2e.". In <start>..HEAD it reports every added test( or it(
# call in such a file. Prints one line per test:
#   "<file>\t<test title>\t<new file|existing file>"
# Prints "No new end-to-end tests" when there are none. It reads JavaScript
# and TypeScript tests only. Changes nothing.
# Usage: new-e2e-tests.sh <start>   (run inside the repo)
set -uo pipefail

die() { printf 'new-e2e-tests: %s\n' "$*" >&2; exit 1; }

start="${1:-}"
[ -n "$start" ] || { echo "usage: new-e2e-tests.sh <start>" >&2; exit 2; }
git rev-parse --show-toplevel >/dev/null 2>&1 || die "not inside a git repo"
git rev-parse --verify --quiet "$start^{commit}" >/dev/null || die "no such commit: $start"
cd "$(git rev-parse --show-toplevel)" || exit 1

found=0
while IFS=$'\t' read -r state path; do
  [ -n "$path" ] || continue
  case "$path" in
    e2e/*|*/e2e/*|*.e2e.*) ;;
    *) continue ;;
  esac
  case "$path" in *.ts|*.tsx|*.js|*.jsx|*.mjs|*.cjs|*.mts|*.cts) ;; *) continue ;; esac
  where="existing file"
  [ "$state" = A ] && where="new file"
  while IFS= read -r title; do
    [ -n "$title" ] || continue
    printf '%s\t%s\t%s\n' "$path" "$title" "$where"
    found=1
  done < <(git diff -U0 "$start..HEAD" -- "$path" |
    sed -nE "s/^\\+[[:space:]]*(test|it)(\\.(only|skip|fixme|fail|slow))?\\([[:space:]]*['\"\`]([^'\"\`]*)['\"\`].*/\\4/p")
done < <(git diff --name-status --diff-filter=AM "$start..HEAD")

[ "$found" -eq 1 ] || echo "No new end-to-end tests"
