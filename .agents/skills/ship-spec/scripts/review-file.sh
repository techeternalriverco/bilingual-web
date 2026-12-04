#!/usr/bin/env bash
# The Review worker's findings file. Counts the fix rounds since the review
# last started in full (the run's start, or the last handoff
# "Spec revised and implemented: review in full: review again"): one round per
# "Findings in <file>" report. A review after "Decision applied" neither
# counts nor resets. Under two rounds, it copies the checked report to
# $MAIN/.pipeline/$SLUG.review-<N>.md, <N> one more than the highest existing,
# and prints that path.
# Usage: review-file.sh <env-file> <checked-report-file>
# Exit codes: 0 copied; 1 usage or no such report; 2 the report does not pass
# code-review's check-findings.sh; 3 two fix rounds already ran: nothing
# copied, ask the Firstmate with the remaining findings instead.
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"
report="${2:-}"
[ -n "$report" ] || die "usage: review-file.sh <env-file> <checked-report-file>"
[ -f "$report" ] || die "no such report: $report"

out="$(bash "$SKILLS_DIR/code-review/scripts/check-findings.sh" "$report" 2>&1)" ||
  fail 2 "the report does not pass check-findings.sh:"$'\n'"$out"

rounds=0
while IFS=$'\t' read -r level message; do
  if [ "$level" = "handoff->review" ] && [ "$message" = "$FULL_REVIEW_HANDOFF" ]; then
    rounds=0
  elif [ "$level" = report ]; then
    code="$(report_code "$message" || true)"
    [ "${code%%$'\t'*}" != findings ] || rounds=$((rounds + 1))
  fi
done < <(entries)
[ "$rounds" -lt 2 ] || fail 3 "$rounds fix rounds ran since the review last started in full; ask the Firstmate with the remaining findings"

n=0
for f in "$MAIN/.pipeline/$SLUG".review-*.md; do
  [ -e "$f" ] || continue
  k="${f##*.review-}" k="${k%.md}"
  case "$k" in '' | *[!0-9]*) continue ;; esac
  [ "$k" -le "$n" ] || n="$k"
done
dest="$MAIN/.pipeline/$SLUG.review-$((n + 1)).md"
cp "$report" "$dest"
printf '%s\n' "$dest"
