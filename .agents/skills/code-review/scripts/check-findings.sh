#!/usr/bin/env bash
# Check a review report against the finding format, and count its findings.
# The report has a "## Bugs" and a "## Spec" section. Each section holds
# findings, or the single line "No findings.", or a note that the axis was
# skipped. A finding is:
#   - **<kind>** | <rule> | `<path>:<line>`     (`-` in place of the path for a
#     - Evidence: ...                            `missing` finding with no place)
#     - Failure: ...     (a `bug` only)
#     - Fix: ...
# Kinds: bug and violation under Bugs; missing, unrequested, and wrong under Spec.
# Prints every problem, one per line, and exits 1. Otherwise prints
# "Bugs: <n>", "Spec: <n>", and "OK", and exits 0.
# Usage: check-findings.sh <report-file>
set -uo pipefail

file="${1:-}"
[ -n "$file" ] || { echo "usage: check-findings.sh <report-file>" >&2; exit 2; }
[ -f "$file" ] || { echo "no such file: $file" >&2; exit 2; }

awk '
function problem(msg) { problems[++np] = msg }
function close_finding() {
  if (kind == "") return
  if (!has_evidence) problem("line " start ": " kind " finding has no Evidence line")
  if (!has_fix) problem("line " start ": " kind " finding has no Fix line")
  if (kind == "bug" && !has_failure) problem("line " start ": bug finding has no Failure line")
  if (kind != "bug" && has_failure) problem("line " start ": only a bug finding has a Failure line")
  kind = ""
}
/^## / {
  close_finding()
  section = ""
  if ($0 ~ /^## Bugs[[:space:]]*$/) { section = "Bugs"; seen_bugs = 1 }
  else if ($0 ~ /^## Spec[[:space:]]*$/) { section = "Spec"; seen_spec = 1 }
  next
}
section == "" { next }
/^- / {
  close_finding()
  start = NR
  has_evidence = has_failure = has_fix = 0
  if (match($0, /^- \*\*[a-z]+\*\* \| /) == 0) {
    problem("line " NR ": a finding starts with \"- **<kind>** | <rule> | `<path>:<line>`\"")
    kind = ""; next
  }
  kind = $0; sub(/^- \*\*/, "", kind); sub(/\*\*.*/, "", kind)
  ok = (section == "Bugs" && (kind == "bug" || kind == "violation")) || (section == "Spec" && (kind == "missing" || kind == "unrequested" || kind == "wrong"))
  if (!ok) problem("line " NR ": \"" kind "\" is not a kind under ## " section)
  n = split($0, parts, / \| /)
  if (n < 3) problem("line " NR ": the first line needs three parts: kind | rule | place")
  else {
    place = parts[n]
    if (place !~ /^`[^`]+:[0-9]+(-[0-9]+)?`[[:space:]]*$/ && !(kind == "missing" && place ~ /^`?-`?[[:space:]]*$/))
      problem("line " NR ": the place must be `<path>:<line>`" (kind == "missing" ? ", or - when the diff has no place for it" : ""))
    if (parts[2] ~ /^[[:space:]]*$/) problem("line " NR ": the rule is empty")
  }
  count[section]++
  next
}
kind != "" && /^  - Evidence:[[:space:]]*[^[:space:]]/ { has_evidence = 1; next }
kind != "" && /^  - Failure:[[:space:]]*[^[:space:]]/ { has_failure = 1; next }
kind != "" && /^  - Fix:[[:space:]]*[^[:space:]]/ { has_fix = 1; next }
END {
  close_finding()
  if (!seen_bugs) problem("no \"## Bugs\" section")
  if (!seen_spec) problem("no \"## Spec\" section")
  if (np > 0) { for (i = 1; i <= np; i++) print problems[i]; exit 1 }
  printf "Bugs: %d\nSpec: %d\nOK\n", count["Bugs"], count["Spec"]
}
' "$file"
