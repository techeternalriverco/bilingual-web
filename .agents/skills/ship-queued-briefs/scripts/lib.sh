# Shared by the ship-queued-briefs scripts. The repo is the checkout this skill
# is installed in: <repo>/.agents/skills/ship-queued-briefs/scripts/lib.sh.
# Briefs live in the laboratory Obsidian vault, reached only through the
# obsidian CLI, which talks to the running Obsidian app.
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
conf="$repo/SETTINGS.conf"

die() {
  printf '%s: %s\n' "$(basename "$0" .sh)" "$*" >&2
  exit 1
}

command -v jq >/dev/null || die "jq is required"
command -v obsidian >/dev/null || die "obsidian CLI is required"

# project= in SETTINGS.conf: the value Brief notes carry in `project`.
[ -f "$conf" ] || die "no $conf"
project="$(sed -nE 's/^project=([A-Za-z0-9._-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$project" ] || die "no project= in $conf"
# owner= in SETTINGS.conf: this project's Firstmate, by name. Records name it
# as written (Kai); Herdr knows the agent by the lowercase form (kai).
owner="$(sed -nE 's/^owner=([^[:space:]]*)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$owner" ] || die "no owner= in $conf"
[[ "$owner" =~ ^[A-Za-z][A-Za-z0-9_-]{0,31}$ ]] || die "owner= in $conf must start with a letter and hold only letters, digits, - or _, at most 32: $owner"

# Run the obsidian CLI on the laboratory vault. It must not read the caller's
# stdin, which may be a loop's input.
lab() {
  obsidian vault=laboratory "$@" </dev/null
}

# Exit 3, with a desktop notification, when the vault cannot be reached: the
# Obsidian app is closed or the vault is not registered. Sets $vault to the
# vault's absolute path.
vault="$(lab vault 2>/dev/null | sed -n 's/^path[[:space:]]*//p' | head -n1)"
if [ -z "$vault" ] || [ ! -d "$vault" ]; then
  osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' \
    "$project: laboratory unavailable" "Open Obsidian so the Firstmate can read its Briefs." >/dev/null 2>&1 || true
  printf '%s: laboratory unavailable: open Obsidian\n' "$(basename "$0" .sh)" >&2
  exit 3
fi

# A Brief given as an absolute path or a vault path, printed as a vault path
# (briefs/<project>/<Title>.md). Dies unless it is one of this project's Briefs.
brief_path() {
  local p="${1#"$vault"/}"
  case "$p" in "briefs/$project/"*.md) ;; *) die "not a Brief of $project: $1" ;; esac
  [ -f "$vault/$p" ] || die "no such Brief: $p"
  printf '%s\n' "$p"
}

# The report note's vault path for a Brief's vault path.
report_path() {
  printf 'reports/%s\n' "${1#briefs/}"
}

# A note's properties as one JSON object; {} when it has none.
props() {
  local out
  out="$(lab properties path="$1" format=json 2>/dev/null)"
  jq -c . <<<"$out" 2>/dev/null || echo '{}'
}

now() {
  date '+%Y-%m-%d %H:%M:%S'
}
