#!/usr/bin/env bash
# Record an escalation in a Brief's report note and move the Brief with it.
#   ask <brief> <question>     add the question and its options under
#                              Escalations, and set the Brief blocked
#   answer <brief> <decision>  add the decision under Escalations, and set the
#                              Brief doing again
# Each entry is stamped with the time. The Escalations section is created when
# the report has none.
# Usage: escalate.sh <ask|answer> <brief> <text>
set -euo pipefail
source "$(dirname "$0")/lib.sh"

cmd="${1:-}" text="${3:-}"
[ -n "${2:-}" ] && [ -n "$text" ] || die "usage: escalate.sh <ask|answer> <brief> <text>"
case "$cmd" in
  ask) from=doing to=blocked label=Question ;;
  answer) from=blocked to=doing label=Decision ;;
  *) die "usage: escalate.sh <ask|answer> <brief> <text>" ;;
esac
note="$(brief_path "$2")"
report="$(report_path "$note")"
[ -f "$vault/$report" ] || die "no report note: $report; start the Brief with next.sh"
[ "$(props "$note" | jq -r '.status // ""')" = "$from" ] || die "$cmd needs a $from Brief: $note"

# One list item; later lines of the text are indented under it.
ENTRY="- $(now) $label: $(printf '%s' "$text" | sed '2,$s/^/  /')"
export ENTRY
with_entry() {
  perl -0pe '
    my $e = $ENV{ENTRY};
    if (/^## Escalations[ \t]*$/m) {
      s{(^## Escalations[ \t]*\n)(.*?)(?=^## |\z)}{
        my ($h, $b) = ($1, $2);
        $b =~ s/^%%.*%%[ \t]*\n?//mg;
        $b =~ s/\A\s+//; $b =~ s/\s+\z//;
        $h . "\n" . ($b ne "" ? "$b\n" : "") . "$e\n\n";
      }mse;
      s/\n+\z/\n/;
    } else {
      s/\s*\z/\n\n## Escalations\n\n$e\n/;
    }
  ' "$vault/$report"
}
write_note "$report" with_entry
set_props "$report" updatedAt "$(now)" updatedBy "$owner"

exec "$(dirname "$0")/set-status.sh" "$2" "$to"
