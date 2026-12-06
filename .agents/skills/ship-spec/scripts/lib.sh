# Shared helpers for ship-spec scripts. Source, do not execute.
set -euo pipefail

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
# Sibling skills sit beside this one: <repo>/.agents/skills/<name>/.
SKILLS_DIR="$(cd "$SCRIPTS_DIR/../.." && pwd)"
# The Orca executable: the one Orca exports to the sessions it starts, else orca.
ORCA="${ORCA_CLI_COMMAND:-orca}"

die() {
  printf 'ship-spec: %s\n' "$*" >&2
  exit 1
}

# fail <code> <reason>: print the reason on stderr and exit with the code.
fail() {
  local code="$1"
  shift
  printf 'ship-spec: %s\n' "$*" >&2
  exit "$code"
}

require_orca() {
  command -v jq >/dev/null || die "jq is required"
  command -v "$ORCA" >/dev/null || die "the Orca CLI is required: $ORCA"
}

load_env() {
  [ -f "${1:-}" ] || die "env file not found: ${1:-<none>}"
  ENV_FILE="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
  # shellcheck disable=SC1090
  source "$ENV_FILE"
  [ -n "${RUN_DIR:-}" ] && [ -d "$RUN_DIR" ] ||
    die "$ENV_FILE names no run folder (RUN_DIR): it predates .pipeline/<brief>/<spec>/; finish that run with the skills it started on"
}

# slugify <text>: lower case, each run of other characters one hyphen, none at
# either end.
slugify() {
  printf '%s' "$1" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g'
}

# run_dir <main> <brief-path> <spec-path>: the folder that holds one Spec run's
# files: .pipeline/<Brief folder>/<Spec folder>/ in the main checkout. The
# Brief folder is named for the Brief's title, as ship-brief's brief-dir.sh
# names it; keep the two in step. The Spec folder is named for the Spec's file.
run_dir() {
  printf '%s/.pipeline/%s/%s\n' "$1" "$(slugify "$(basename "$2" .md)")" "$(slugify "$(basename "$3" .md)")"
}

# Append one entry to the run's status file: log <level> <message>. Levels:
# info, report, and ask (report.sh, for workers), answer (decide.sh),
# handoff-><stage> (handoff.sh), done (cleanup.sh), and fail, which only
# launch.sh writes when the Implement worker did not start.
log() {
  printf -- '- %s [%s] %s\n' "$(date '+%F %T')" "$1" "$(printf '%s' "$2" | tr '\n' ' ')" >>"$STATUS_FILE"
}

# The status file's entries, one per line, as "<level>\t<message>", oldest first.
entries() {
  sed -nE 's/^- [0-9]{4}-[0-9-]+ [0-9:]+ \[([^]]+)\] (.*)$/\1	\2/p' "$STATUS_FILE"
}

# --- Reports: the canonical texts, written by report.sh and read by advance.sh
# and review-file.sh. Keep report_text and report_code paired.

# report_text <code> [args...]: the text a report logs and a worker sends.
report_text() {
  case "$1" in
    tickets-implemented) printf 'Tickets implemented' ;;
    findings) printf 'Findings in %s' "$2" ;;
    fixes) printf 'Fixes committed for %s' "$2" ;;
    respec-implemented) printf 'Spec revised and implemented: review in full' ;;
    narrow) printf 'Fix rounds used up: narrow the scope for %s' "$2" ;;
    narrowed-implemented) printf 'Spec narrowed and implemented: check what was dropped' ;;
    decision-applied) printf 'Decision applied: %s' "$2" ;;
    merged) printf 'Merged into %s at %s' "$2" "$3"; [ -z "${4:-}" ] || printf '; %s' "$4" ;;
    failed) printf 'Failed in %s: %s' "$2" "$3" ;;
    *) return 1 ;;
  esac
}

# report_code <text>: print "<code>\t<argument>" for a report's text, or
# return 1 for text no report code produces.
report_code() {
  case "$1" in
    'Tickets implemented') printf 'tickets-implemented\t\n' ;;
    'Findings in '?*) printf 'findings\t%s\n' "${1#Findings in }" ;;
    'Fixes committed for '?*) printf 'fixes\t%s\n' "${1#Fixes committed for }" ;;
    'Spec revised and implemented: review in full') printf 'respec-implemented\t\n' ;;
    'Fix rounds used up: narrow the scope for '?*) printf 'narrow\t%s\n' "${1#Fix rounds used up: narrow the scope for }" ;;
    'Spec narrowed and implemented: check what was dropped') printf 'narrowed-implemented\t\n' ;;
    'Decision applied: '?*) printf 'decision-applied\t%s\n' "${1#Decision applied: }" ;;
    'Merged into '?*) printf 'merged\t%s\n' "${1#Merged into }" ;;
    'Failed in implement: '* | 'Failed in review: '*) printf 'failed\t%s\n' "${1#Failed in }" ;;
    *) return 1 ;;
  esac
}

# The handoff that sends a report back to the Review worker.
review_again() { printf '%s: review again' "$1"; }

# Fix rounds per Spec: FIX_ROUNDS before the one ask, FIX_ROUNDS more after it
# (review-file.sh). The ask's question starts with LIMIT_ASK and names the
# remaining findings' file; it is logged as "[ask] review: <question>".
FIX_ROUNDS=3
LIMIT_ASK='Fix round limit reached: decide the remaining findings in'

# --- Specs and Tickets

# spec_status <file>: the Status: on a Spec's or Ticket's first line.
spec_status() { sed -n '1s/^Status: //p' "$1"; }

# spec_title <file>: the Spec's "# " heading.
spec_title() { sed -n 's/^# //p' "$1" | head -n1; }

set_spec_status() { bash "$SKILLS_DIR/to-spec/scripts/set-status.sh" "$@" >/dev/null; }
set_ticket_status() { bash "$SKILLS_DIR/to-tickets/scripts/set-status.sh" "$@" >/dev/null; }

# The run's Tickets in the worktree, one path per line, in filename order.
tickets() {
  local t
  for t in "$WORKTREE/$TODO_DIR"/[0-9][0-9]-*.md; do
    [ -f "$t" ] && printf '%s\n' "$t"
  done
}

# unfinished_tickets <allowed-status...>: print each Ticket whose status is
# none of the allowed ones (superseded and cancelled always count as finished)
# as "<file name>: <status>".
unfinished_tickets() {
  local t s ok a
  while IFS= read -r t; do
    s="$(spec_status "$t")"
    ok=0
    for a in "$@" superseded cancelled; do [ "$s" = "$a" ] && ok=1; done
    [ "$ok" -eq 1 ] || printf '%s: %s\n' "$(basename "$t")" "${s:-no status}"
  done < <(tickets)
}

worktree_clean() { [ -z "$(git -C "$WORKTREE" status --porcelain)" ]; }

# The merge commit merge.sh made for this Spec on $TARGET: a first-parent
# merge whose subject names $BRANCH and whose body names $SPEC, and whose
# second parent the branch contains. Prints nothing when there is none.
merge_commit() {
  local sha subject
  while IFS=$'\t' read -r sha subject; do
    case "$subject" in "Merge $BRANCH: "*) ;; *) continue ;; esac
    git -C "$MAIN" merge-base --is-ancestor "$sha^2" "$BRANCH" 2>/dev/null || continue
    printf '%s\n' "$sha"
    return 0
  done < <(git -C "$MAIN" log --first-parent --merges -F --grep="Spec: $SPEC" --format='%H%x09%s' "$TARGET" 2>/dev/null)
}
