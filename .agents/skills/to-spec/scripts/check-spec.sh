#!/usr/bin/env bash
# Check the structure of one or more Specs, given in dependency order:
# status line, path and slug, title, Brief line, Depends on paths and order,
# template sections, User Story numbering, and leftover template text.
# Prints every problem found, one per line, and exits 1; prints "OK" and
# exits 0 when every Spec passes. The meaning of a Spec is spec-lint's job.
# With --revision, for a Spec revised after it was planned: the status line
# may hold any Spec status, and a Depends on item need only name an existing
# Spec, not an earlier one in this run.
# Usage: check-spec.sh [--revision] <spec-path>...
set -uo pipefail

usage() { echo "usage: check-spec.sh [--revision] <spec-path>..." >&2; exit 2; }
revision=0
if [ "${1:-}" = --revision ]; then revision=1; shift; fi
[ $# -gt 0 ] || usage

# Every Spec status, as references/spec-status.md lists them.
statuses="ready_for_planning planned implementing completed merged blocked superseded cancelled"

problems=()
problem() { problems+=("$*"); }

# Print a path relative to its git repo root.
repo_rel() {
  local p="$1" dir root
  dir="$(cd "$(dirname "$p")" 2>/dev/null && pwd -P)" || return 1
  root="$(git -C "$dir" rev-parse --show-toplevel 2>/dev/null)" || return 1
  root="$(cd "$root" && pwd -P)"
  p="$dir/$(basename "$p")"
  printf '%s\n' "${p#"$root"/}"
}

# Repo-relative paths of the Specs checked so far, newline-separated.
earlier=""
for spec in "$@"; do
  if [ ! -f "$spec" ]; then
    problem "$spec: no such file"
    continue
  fi
  rel="$(repo_rel "$spec")" || { problem "$spec: not inside a git repo"; continue; }
  root="$(git -C "$(dirname "$spec")" rev-parse --show-toplevel)"
  name="$rel"

  first="$(sed -n 1p "$spec")"
  if [ "$revision" -eq 1 ]; then
    known=0
    for st in $statuses; do [ "$first" = "Status: $st" ] && known=1; done
    [ "$known" -eq 1 ] || problem "$name: first line must be exactly 'Status: <status>' with a status from references/spec-status.md"
  else
    [ "$first" = "Status: ready_for_planning" ] || problem "$name: first line must be exactly 'Status: ready_for_planning'"
  fi
  sed -n 2p "$spec" | grep -qE '^# [^[:space:]<]' || problem "$name: second line must be '# <Spec title>'"

  if [[ "$rel" =~ (^|/)specs/[0-9]{4}-[0-9]{2}-[0-9]{2}/([^/]+)\.md$ ]]; then
    slug="${BASH_REMATCH[2]}"
    if [[ ! "$slug" =~ ^[a-z][a-z0-9]*(-[a-z0-9]+)*$ ]] || [ ${#slug} -gt 24 ]; then
      problem "$name: slug '$slug' must be kebab-case, start with a letter, and have at most 24 characters"
    fi
  else
    problem "$name: path must be specs/YYYY-MM-DD/<slug>.md"
  fi

  brief="$(grep -m1 '^Brief:' "$spec")"
  if [ -n "$brief" ]; then
    if [[ "$brief" =~ ^Brief:\ \`(/[^\`]+)\`$ ]]; then
      [ -f "${BASH_REMATCH[1]}" ] || problem "$name: Brief does not exist: ${BASH_REMATCH[1]}"
    else
      problem "$name: Brief line must be 'Brief: \`<absolute path>\`'"
    fi
  fi

  deps="$(awk '/^Depends on:/{ d = 1; next } d && /^- /{ print; next } d && /^[[:space:]]*$/{ next } d { exit }' "$spec")"
  while IFS= read -r dep; do
    [ -n "$dep" ] || continue
    if [[ "$dep" =~ ^-\ \`([^\`]+)\`:\ [^[:space:]] ]]; then
      d="${BASH_REMATCH[1]}"
      [ -f "$root/$d" ] || problem "$name: Depends on a missing Spec: $d"
      [ "$revision" -eq 1 ] || printf '%s\n' "$earlier" | grep -qxF "$d" || problem "$name: Depends on $d, which is not an earlier Spec in this run"
    else
      problem "$name: Depends on item must be '- \`<repo path>\`: <what it provides>': $dep"
    fi
  done <<<"$deps"

  for section in "Problem Statement" "Solution" "User Stories" "Implementation Decisions" "Testing Decisions" "Out of Scope"; do
    grep -qx "## $section" "$spec" || problem "$name: missing section '## $section'"
  done

  stories="$(awk '/^## /{ in_us = ($0 ~ /^## User Stories[[:space:]]*$/); next } in_us && /^[0-9]+\. /{ sub(/\..*/, ""); print }' "$spec")"
  if [ -z "$stories" ]; then
    problem "$name: no numbered User Stories"
  else
    expected=1
    for s in $stories; do
      [ "$s" -eq "$expected" ] || { problem "$name: User Stories must be numbered 1, 2, 3, ... without gaps; found $s where $expected belongs"; break; }
      expected=$((expected + 1))
    done
  fi

  # A new end-to-end test is written as "New end-to-end test: <flow>". A Spec
  # that serves a Brief may plan one only when the Brief names a flow.
  if grep -qE '^[-*[:space:]]*New end-to-end test:' "$spec" && [[ "$brief" =~ ^Brief:\ \`(/[^\`]+)\`$ ]] && [ -f "${BASH_REMATCH[1]}" ]; then
    grep -qE '^[-*[:space:]]*New end-to-end user flow:' "${BASH_REMATCH[1]}" ||
      problem "$name: plans a new end-to-end test, but the Brief names no 'New end-to-end user flow:'"
  fi

  for leftover in "<Spec title>" "<absolute path of the Brief" "<path of an earlier sibling Spec>" "Only when the Spec serves a Brief" "Only when the work was split" "<user-story-example>" "A numbered list of user stories that covers"; do
    grep -qF "$leftover" "$spec" && problem "$name: template text left in: '$leftover'"
  done

  earlier="$earlier$rel"$'\n'
done

if [ ${#problems[@]} -eq 0 ]; then
  echo OK
  exit 0
fi
printf '%s\n' "${problems[@]}" | awk '!seen[$0]++'
exit 1
