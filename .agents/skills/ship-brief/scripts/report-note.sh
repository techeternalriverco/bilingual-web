#!/usr/bin/env bash
# Read or write a Brief's report note in the laboratory vault,
# reports/<project>/<Title>.md, created by next.sh when the Brief started.
#   read <brief>                print the report note
#   write <brief> <body-file>   replace everything below the frontmatter with
#                               the file's contents; the frontmatter is kept
#   set <brief> version <value> set the report's version property
# Every write stamps the report's updatedAt and updatedBy (owner= in SETTINGS.conf).
# Exits 3 when the vault is not on disk.
# Usage: report-note.sh <read|write|set> <brief> [...]
set -euo pipefail
source "$(dirname "$0")/lib.sh"

cmd="${1:-}"
[ -n "$cmd" ] && [ -n "${2:-}" ] || die "usage: report-note.sh <read|write|set> <brief> [...]"
report="$(report_path "$(brief_path "$2")")"
[ -f "$vault/$report" ] || die "no report note: $report; start the Brief with next.sh"

# The report with everything below its frontmatter replaced by a file's contents.
with_body() {
  awk 'NR == 1 && $0 == "---" { f = 1; print; next } f { print; if ($0 == "---") exit }' "$vault/$report"
  cat "$1"
  printf '\n'
}

case "$cmd" in
  read)
    cat "$vault/$report"
    ;;
  write)
    body="${3:-}"
    [ -f "$body" ] || die "usage: report-note.sh write <brief> <body-file>"
    # The frontmatter is the first "---" block; keep it exactly as it is.
    [ "$(head -n1 "$vault/$report")" = "---" ] || die "report note has no frontmatter: $report"
    write_note "$report" with_body "$body"
    set_props "$report" updatedAt "$(now)" updatedBy "$owner"
    ;;
  set)
    [ "${3:-}" = version ] && [ -n "${4:-}" ] || die "usage: report-note.sh set <brief> version <value>"
    set_props "$report" version "$4" updatedAt "$(now)" updatedBy "$owner"
    ;;
  *)
    die "unknown command: $cmd"
    ;;
esac
