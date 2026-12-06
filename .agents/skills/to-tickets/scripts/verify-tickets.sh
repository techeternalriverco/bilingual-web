#!/usr/bin/env bash
# Verify a Ticket sequence: file names, status lines, required fields, a
# command in each Validation field, leftover "<fill in:" notes, blocking
# edges, size, and, given the source Spec, User Story coverage.
# Prints every problem found, one per line, and exits 1; prints "OK" and
# exits 0 when the sequence passes.
# Usage: verify-tickets.sh <ticket-dir> [spec-path]
set -uo pipefail

dir="${1:-}" spec="${2:-}"
[ -n "$dir" ] || { echo "usage: verify-tickets.sh <ticket-dir> [spec-path]" >&2; exit 2; }
[ -d "$dir" ] || { echo "no such directory: $dir" >&2; exit 2; }
[ -z "$spec" ] || [ -f "$spec" ] || { echo "no such spec: $spec" >&2; exit 2; }

problems=()
problem() { problems+=("$*"); }

files=()
for f in "$dir"/*.md; do
  [ -e "$f" ] && files+=("$f")
done
count=${#files[@]}
[ "$count" -gt 0 ] || problem "no Ticket files in $dir"
[ "$count" -le 5 ] || problem "$count Tickets; a sequence holds at most 5"

# Every Covers number across the sequence, space-separated, for the coverage check.
covered=" "
expected=1
for f in "${files[@]+"${files[@]}"}"; do
  name="$(basename "$f")"
  if [[ ! "$name" =~ ^([0-9]{2})-[a-z0-9]+(-[a-z0-9]+)*\.md$ ]]; then
    problem "$name: name must be NN-<ticket-slug>.md"
    continue
  fi
  nn="${BASH_REMATCH[1]}"
  n=$((10#$nn))
  [ "$n" -eq "$expected" ] || problem "$name: expected number $(printf %02d "$expected"); numbers run from 01 without gaps"
  expected=$((n + 1))

  [ "$(sed -n 1p "$f")" = "Status: ready_for_agent" ] || problem "$name: first line must be exactly 'Status: ready_for_agent'"
  sed -n 2p "$f" | grep -qE "^# $nn: [^[:space:]]" || problem "$name: second line must be '# $nn: <Ticket title>'"

  for field in "What to build" "Source" "Blocked by" "Validation"; do
    grep -q "^\*\*$field:\*\*" "$f" || problem "$name: missing '**$field:**'"
  done
  grep -q '^- \[ \] ' "$f" || problem "$name: no acceptance criteria ('- [ ] ...')"
  grep -qF '<fill in:' "$f" && problem "$name: a '<fill in: ...>' note is left in"
  # The Validation field, up to the next blank line, must name a command in backticks.
  awk '/^\*\*Validation:\*\*/{ v = 1 } v && /^[[:space:]]*$/{ exit } v' "$f" | grep -q '`[^`][^`]*`' ||
    problem "$name: '**Validation:**' names no command in backticks"

  blocked="$(grep -m1 '^\*\*Blocked by:\*\*' "$f" | sed 's/^\*\*Blocked by:\*\*//')"
  for b in $(printf '%s' "$blocked" | grep -oE '[0-9]+'); do
    [ $((10#$b)) -lt "$n" ] || problem "$name: blocked by $b, which is not an earlier Ticket"
  done

  if [ -n "$spec" ]; then
    covers="$(grep -m1 '^\*\*Covers:\*\*' "$f")"
    if [ -z "$covers" ]; then
      problem "$name: missing '**Covers:**' with the Spec's User Story numbers"
    else
      for c in $(printf '%s' "$covers" | grep -oE '#[0-9]+' | tr -d '#'); do
        covered="$covered$((10#$c)) "
      done
    fi
  fi
done

if [ -n "$spec" ]; then
  stories="$(awk '/^## /{ in_us = ($0 ~ /^## User Stories[[:space:]]*$/); next } in_us && /^[0-9]+\. /{ sub(/\..*/, ""); print }' "$spec")"
  [ -n "$stories" ] || problem "$(basename "$spec"): no numbered User Stories found"
  for s in $stories; do
    case "$covered" in *" $s "*) ;; *) problem "User Story #$s is not in any Ticket's Covers" ;; esac
  done
  for c in $covered; do
    printf '%s\n' "$stories" | grep -qx "$c" || problem "Covers names User Story #$c, which the Spec does not have"
  done
fi

if [ ${#problems[@]} -eq 0 ]; then
  echo OK
  exit 0
fi
printf '%s\n' "${problems[@]}" | awk '!seen[$0]++'
exit 1
