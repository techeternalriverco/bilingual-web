#!/usr/bin/env bash
# Find this project's next Brief in the laboratory vault and print one line
# that says what the Firstmate does next:
#   reply<TAB><text>                  reply with the text and stop: a pipeline is at
#                                     work, the queue is held, or the queue is empty
#   start<TAB><brief>                 a todo Brief was started: deliver it
#   resume<TAB><brief><TAB><where>    a run is underway and the next move is the
#                                     Firstmate's; <where> is "the report note", or a
#                                     pipeline's slug, last status entry, and env file
#   escalate<TAB><brief><TAB><reason> a pipeline's workers have all exited
#   blocked<TAB><brief><TAB><text>    the run waits for the answer to its escalation;
#                                     <text> is the reply to give without one
# <brief> is the note's absolute path. Starting a Brief creates its report note
# from the vault's "Report templates", records the main checkout's commit as
# the report's base property, creates its folder and row in .pipeline/index.jsonl
# (see lib.sh), then sets its status to doing and links the two both ways. The
# next Brief is the oldest todo by createdAt whose every dependency is done.
# Exits 1 with the reason when the main checkout is not on the ship branch, a
# Brief note cannot be read, or a Brief cannot start because the checkout has
# uncommitted changes. Exits 3 when the vault is not on disk.
# Usage: next.sh
set -euo pipefail
source "$(dirname "$0")/lib.sh"

# The Firstmate works in the main checkout on the ship branch, target= in
# SETTINGS.conf, whatever the queue holds.
target="$(sed -nE 's/^target=([A-Za-z0-9._\/-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$target" ] || die "no target= in $conf"
branch="$(git -C "$repo" branch --show-current 2>/dev/null || true)"
[ "$branch" = "$target" ] || die "the main checkout is on '${branch:-no branch}', not the ship branch '$target'"

notes="$(cd "$vault" && find "briefs/$project" -type f -name '*.md' ! -name '.*' 2>/dev/null | sort || true)"
all="$(
  while IFS= read -r note; do
    [ -n "$note" ] || continue
    p="$(props "$note")" || exit 1
    jq -c --arg path "$note" '{path: $path} + .' <<<"$p"
  done <<<"$notes" | jq -sc '.'
)"

# The vault's "Report templates" note with the {{date:...}}, {{time:...}} and
# {{title}} placeholders filled in as Obsidian's Templates plugin would.
# Dies on any placeholder it does not know, so a template change is noticed.
template="$vault/templates/Report templates.md"
from_template() {
  [ -f "$template" ] || die "no template: ${template#"$vault"/}"
  TITLE="$1" DAY="${2% *}" TIME="${2#* }" perl -pe '
    s/\{\{date(:YYYY-MM-DD)?\}\}/$ENV{DAY}/g;
    s/\{\{time(:HH:mm:ss)?\}\}/$ENV{TIME}/g;
    s/\{\{title\}\}/$ENV{TITLE}/g;
    die "unknown template placeholder: $&\n" if /\{\{[^}]*\}\}/;
  ' "$template"
}

# Make sure a Brief has its report note: ensure_report <brief-vault-path>.
# A report left from an earlier start is kept: it is the run's memory.
ensure_report() {
  local note="$1" report
  report="$(report_path "$note")"
  [ -f "$vault/$report" ] || write_note "$report" from_template "$(basename "$note" .md)" "$(now)"
  [ -n "$(props "$report" | jq -r '.brief // empty')" ] ||
    set_props "$report" project "$project" brief "[[${note%.md}]]" createdBy "$owner"
}

# True when no worker is left on a run that expects one: workers_gone <run>
# <worktree> <status-file>. Orca lists the Run's workers in that worktree, and
# every one of them has exited, with nothing logged for five minutes, so a
# worker that is only starting or reopening is not counted. When Orca cannot be
# asked, lists no worker there, or cannot prove an exit, the workers count as
# still there.
orca="${ORCA_CLI_COMMAND:-orca}"
workers_gone() {
  local out
  [ -n "$1" ] && command -v "$orca" >/dev/null || return 1
  [ -n "$(find "$3" -mmin +5 2>/dev/null)" ] || return 1
  out="$("$orca" orchestration worker-list --environment local --run "$1" --json 2>/dev/null)" || return 1
  jq -e --arg wt "$2" '[.result.workers[]? | select((.workspace // "") | endswith("::" + $wt)) | .liveness]
    | length > 0 and all(. == "exited")' <<<"$out" >/dev/null 2>&1
}

active="$(jq -r --arg p "$project" '[.[] | select(.project == $p and (.status == "doing" or .status == "blocked"))]
  | sort_by(.createdAt // "") | .[0] // empty | "\(.status)\t\(.path)\t\(.report // "")"' <<<"$all")"
if [ -n "$active" ]; then
  IFS=$'\t' read -r state note linked <<<"$active"
  # A Brief that started before the index existed gets its row now.
  index_start "$note"
  report="$(report_path "$note")"
  title="$(basename "$note" .md)"
  # A start that stopped halfway leaves a Brief without its report; finish it.
  ensure_report "$note"
  [ -n "$linked" ] || set_props "$note" report "[[${report%.md}]]"
  # A doing Brief's ship-spec pipeline is in flight while the worktree its
  # env file names still exists: launch.sh creates it, cleanup.sh removes it.
  # The run waits on the Firstmate when its status file's last entry is a
  # worker's report or ask, or the fail launch.sh logs when the Implement
  # worker did not start: the next move is the Firstmate's. After any
  # other entry, the Firstmate's own [answer] and [handoff] included, a worker
  # has the next move: the pipeline is at work, or stale when every worker has
  # exited.
  if [ "$state" = doing ]; then
    while IFS= read -r env; do
      [ -n "$env" ] || continue
      # Env files are written by ship-spec launch.sh; read them in a subshell.
      # shellcheck disable=SC1090
      fields="$( (source "$env" && printf '%s\t%s\t%s\t%s\t%s' "${BRIEF:-}" "${WORKTREE:-}" "${SLUG:-}" "${STATUS_FILE:-}" "${RUN:-}") 2>/dev/null)" || continue
      IFS=$'\t' read -r e_brief e_worktree e_slug e_status e_run <<<"$fields"
      [ "$e_brief" = "$vault/$note" ] && [ -n "$e_worktree" ] && [ -d "$e_worktree" ] || continue
      last="$(grep -E '^- [0-9]{4}-' "$e_status" 2>/dev/null | tail -n1 || true)"
      if [[ "$last" =~ ^-\ [0-9-]+\ [0-9:]+\ \[(report|ask|fail)\] ]]; then
        printf 'resume\t%s\t%s: %s; env file %s\n' "$vault/$note" "$e_slug" "${last#- }" "$env"
      elif workers_gone "$e_run" "$e_worktree" "$e_status"; then
        printf 'escalate\t%s\t%s: every worker has exited; worktree %s, status file %s\n' "$vault/$note" "$e_slug" "$e_worktree" "$e_status"
      else
        printf 'reply\tbusy: %s (%s running)\n' "$title" "$e_slug"
      fi
      exit 0
    done < <(/bin/ls -t "$repo"/.pipeline/*/*/run.env 2>/dev/null || true)
  fi
  if [ "$state" = blocked ]; then
    printf 'blocked\t%s\tblocked: %s, waiting for an answer to its escalation\n' "$vault/$note" "$title"
  else
    printf 'resume\t%s\tthe report note\n' "$vault/$note"
  fi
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
          | $state[$d] == "done"))]
  | sort_by(.createdAt // "") | .[0].path // empty' <<<"$all")"
if [ -z "$note" ]; then
  held="$(jq -r --arg p "$project" '[.[] | select(.project == $p and .status == "todo")] | length' <<<"$all")"
  if [ "$held" -gt 0 ]; then
    [ "$held" -eq 1 ] && waits="Brief waits" || waits="Briefs wait"
    printf 'reply\tqueue held: %s %s on a dependency\n' "$held" "$waits"
  else
    printf 'reply\tqueue empty\n'
  fi
  exit 0
fi

report="$(report_path "$note")"
title="$(basename "$note" .md)"

# A Brief starts only in a clean checkout. Checked before anything is written,
# so a Brief that cannot start stays todo.
dirty="$(git -C "$repo" status --porcelain | head -n5)"
[ -z "$dirty" ] || die "the main checkout has uncommitted changes; \"$title\" not started:"$'\n'"$dirty"

# The report first, the status last: a start that stops halfway leaves the
# Brief todo, and the next run starts it again.
ensure_report "$note"
# The commit the Brief's work starts from, kept from an earlier start.
[ -n "$(props "$report" | jq -r '.base // empty')" ] || set_props "$report" base "$(git -C "$repo" rev-parse HEAD)"
# Its folder and index row under .pipeline/, kept from an earlier start.
index_start "$note"
set_props "$note" status doing updatedAt "$(now)" updatedBy "$owner" report "[[${report%.md}]]"

[ "$(props "$note" | jq -r '.status')" = doing ] || die "could not start $title"
printf 'start\t%s\n' "$vault/$note"
