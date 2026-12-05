#!/usr/bin/env bash
# The Review worker's findings file. Copies the checked report to
# $MAIN/.pipeline/$SLUG.review-<N>.md, <N> one more than the highest existing,
# and prints that path. Then it counts the Spec's fix rounds, one per
# "Findings in <file>" report, over the whole run: a Spec revision or a
# Decision applied resets nothing. The first $FIX_ROUNDS rounds run freely;
# the next review with findings asks the Firstmate, once per Spec, as
# "[ask] review: $LIMIT_ASK <file>"; $FIX_ROUNDS more rounds may run after that
# ask; the review after those has the Firstmate narrow the scope.
# Usage: review-file.sh <env-file> <checked-report-file>
# Exit codes: 0 copied: report the findings; 1 usage or no such report;
# 2 the report does not pass code-review's check-findings.sh (nothing copied);
# 3 the first limit: copied and the Firstmate asked, end your turn; 4 the same,
# but Orca refused the logged ask: ask your coordinator as your Orca preamble
# says; 5 the second limit: copied, report `narrow <file>`; nobody is asked.
source "$(dirname "$0")/lib.sh"
load_env "${1:-}"
report="${2:-}"
[ -n "$report" ] || die "usage: review-file.sh <env-file> <checked-report-file>"
[ -f "$report" ] || die "no such report: $report"

out="$(bash "$SKILLS_DIR/code-review/scripts/check-findings.sh" "$report" 2>&1)" ||
  fail 2 "the report does not pass check-findings.sh:"$'\n'"$out"

# Fix rounds since the limit ask, or since the start when none was asked.
rounds=0 asked=0
while IFS=$'\t' read -r level message; do
  if [ "$level" = ask ] && [[ "$message" == "review: $LIMIT_ASK "* ]]; then
    asked=1 rounds=0
  elif [ "$level" = report ]; then
    code="$(report_code "$message" || true)"
    [ "${code%%$'\t'*}" != findings ] || rounds=$((rounds + 1))
  fi
done < <(entries)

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

[ "$rounds" -ge "$FIX_ROUNDS" ] || exit 0
[ "$asked" -eq 0 ] ||
  fail 5 "$rounds more fix rounds ran after the limit ask; there is no second ask: report.sh report narrow $dest"
rc=0
bash "$SCRIPTS_DIR/report.sh" "$ENV_FILE" ask review "$LIMIT_ASK $dest" >/dev/null || rc=$?
case "$rc" in
  0) fail 3 "$rounds fix rounds ran; asked the Firstmate with the remaining findings in $dest: end your turn" ;;
  3) fail 4 "$rounds fix rounds ran; the ask is logged but Orca refused it; ask your coordinator as your Orca preamble says: $LIMIT_ASK $dest" ;;
  *) die "report.sh ask failed (exit $rc)" ;;
esac
