#!/usr/bin/env bash
# Find this project's next Brief in the laboratory vault and print one line:
#   running<TAB><brief><TAB><report><TAB><slug>         a doing Brief's pipeline is at work
#   waiting<TAB><brief><TAB><report><TAB><slug><TAB><status-file>
#                                                        its pipeline waits on an ask or fail
#   active<TAB><doing|blocked><TAB><brief><TAB><report>  a run is active, no pipeline in flight
#   started<TAB><brief><TAB><report>                     a todo Brief was started
#   queue empty                                          nothing to start
# <brief> is the note's absolute path, <report> its report note's vault path.
# Starting a Brief sets its status to doing, creates its report note from the
# vault's "Report templates", and links the two both ways. The next Brief is
# the oldest todo by createdAt whose every dependency is done or partial.
# Exits 3 when the vault cannot be reached.
# Usage: next.sh
set -euo pipefail
source "$(dirname "$0")/lib.sh"

notes="$(lab files folder="briefs/$project" ext=md 2>/dev/null | grep -E '\.md$' || true)"
all="$(
  while IFS= read -r note; do
    [ -n "$note" ] || continue
    props "$note" | jq -c --arg path "$note" '{path: $path} + .'
  done <<<"$notes" | jq -sc '.'
)"

active="$(jq -r --arg p "$project" '[.[] | select(.project == $p and (.status == "doing" or .status == "blocked"))]
  | sort_by(.createdAt // "") | .[0] // empty | "\(.status)\t\(.path)"' <<<"$all")"
if [ -n "$active" ]; then
  IFS=$'\t' read -r state note <<<"$active"
  # A doing Brief's ship-spec-auto pipeline is in flight while the worktree its
  # env file names still exists: launch.sh creates it, cleanup.sh removes it.
  # The run waits on the Firstmate when its status file's last entry is an ask
  # or a fail; otherwise the pipeline is at work and needs nothing. A [stalled]
  # line only marks a prompt that never took, so the entry before it counts.
  if [ "$state" = doing ]; then
    while IFS= read -r env; do
      [ -n "$env" ] || continue
      # Env files are written by ship-spec-auto launch.sh; read them in a subshell.
      # shellcheck disable=SC1090
      fields="$( (source "$env" && printf '%s\t%s\t%s\t%s' "${BRIEF:-}" "${WORKTREE:-}" "${SLUG:-}" "${STATUS_FILE:-}") 2>/dev/null)" || continue
      IFS=$'\t' read -r e_brief e_worktree e_slug e_status <<<"$fields"
      [ "$e_brief" = "$vault/$note" ] && [ -n "$e_worktree" ] && [ -d "$e_worktree" ] || continue
      last="$(grep -E '^- [0-9]{4}-' "$e_status" 2>/dev/null | grep -vE '^- [0-9-]+ [0-9:]+ \[stalled\]' | tail -n1 || true)"
      if [[ "$last" =~ ^-\ [0-9-]+\ [0-9:]+\ \[(ask|fail)\] ]]; then
        printf 'waiting\t%s\t%s\t%s\t%s\n' "$vault/$note" "$(report_path "$note")" "$e_slug" "$e_status"
      else
        printf 'running\t%s\t%s\t%s\n' "$vault/$note" "$(report_path "$note")" "$e_slug"
      fi
      exit 0
    done < <(/bin/ls -t "$repo"/.pipeline/*.env 2>/dev/null || true)
  fi
  printf 'active\t%s\t%s\t%s\n' "$state" "$vault/$note" "$(report_path "$note")"
  exit 0
fi

# A dependency is a wikilink, "[[briefs/<project>/<Title>]]", resolved against
# the notes listed above; one that names no note of this project never counts
# as finished.
note="$(jq -r --arg p "$project" '
  (map({key: (.path | sub("\\.md$"; "")), value: .status}) | from_entries) as $state
  | [.[] | select(.project == $p and .status == "todo")
      | select(all((.dependency // [])[];
          (sub("^\\[\\["; "") | sub("(\\|.*)?\\]\\]$"; "") | sub("\\.md$"; "")) as $d
          | ($state[$d] == "done" or $state[$d] == "partial")))]
  | sort_by(.createdAt // "") | .[0].path // empty' <<<"$all")"
if [ -z "$note" ]; then
  echo "queue empty"
  exit 0
fi

report="$(report_path "$note")"
title="$(basename "$note" .md)"
stamp="$(now)"

lab property:set path="$note" name=status value=doing >/dev/null
lab property:set path="$note" name=updatedAt value="$stamp" >/dev/null
lab property:set path="$note" name=updatedBy value="$owner" >/dev/null

# A report left from an earlier start is kept: it is the run's memory.
if [ ! -f "$vault/$report" ]; then
  lab create path="$report" template="Report templates" >/dev/null
  lab property:set path="$report" name=project value="$project" >/dev/null
  lab property:set path="$report" name=brief value="[[${note%.md}]]" >/dev/null
  lab property:set path="$report" name=createdBy value="$owner" >/dev/null
fi
lab property:set path="$note" name=report value="[[${report%.md}]]" >/dev/null

[ "$(props "$note" | jq -r '.status')" = doing ] || die "could not start $title"
printf 'started\t%s\t%s\n' "$vault/$note" "$report"
