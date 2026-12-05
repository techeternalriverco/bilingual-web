# Shared by the ship-brief scripts. The repo is the checkout this skill is
# installed in: <repo>/.agents/skills/ship-brief/scripts/lib.sh.
# Briefs live in the laboratory Obsidian vault. The scripts read and write its
# Markdown files directly, so the Obsidian app need not be running: when it
# is, it picks up the changes from disk, and Obsidian Sync carries them on.
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
conf="$repo/SETTINGS.conf"

die() {
  printf '%s: %s\n' "$(basename "$0" .sh)" "$*" >&2
  exit 1
}

command -v jq >/dev/null || die "jq is required"
command -v yq >/dev/null || die "yq is required (brew install yq)"

# project= in SETTINGS.conf: the value Brief notes carry in `project`.
[ -f "$conf" ] || die "no $conf"
project="$(sed -nE 's/^project=([A-Za-z0-9._-]+)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$project" ] || die "no project= in $conf"
# owner= in SETTINGS.conf: this project's Firstmate, by name, as records name it (Kai).
owner="$(sed -nE 's/^owner=([^[:space:]]*)[[:space:]]*$/\1/p' "$conf" | head -n1)"
[ -n "$owner" ] || die "no owner= in $conf"
[[ "$owner" =~ ^[A-Za-z][A-Za-z0-9_-]{0,31}$ ]] || die "owner= in $conf must start with a letter and hold only letters, digits, - or _, at most 32: $owner"

# Show that the vault cannot be reached, as a desktop notification and on stderr.
unavailable_notice() {
  osascript -e 'on run argv' -e 'display notification (item 2 of argv) with title (item 1 of argv)' -e 'end run' \
    "$project: laboratory unavailable" "$1" >/dev/null 2>&1 || true
  printf '%s: laboratory unavailable: %s\n' "$(basename "$0" .sh)" "$1" >&2
}

# $vault is the vault's absolute path: LAB_VAULT when set, else the vault named
# laboratory in Obsidian's own vault list. Exit 3 when it is not a directory.
vault="${LAB_VAULT:-}"
if [ -z "$vault" ]; then
  registry="$HOME/Library/Application Support/obsidian/obsidian.json"
  vault="$(jq -r '[.vaults[]?.path | select(test("/laboratory$"))][0] // empty' "$registry" 2>/dev/null || true)"
fi
if [ -z "$vault" ] || [ ! -d "$vault" ]; then
  unavailable_notice "No laboratory vault on disk${vault:+ at $vault}."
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

# A note's properties as one JSON object; {} when it has no frontmatter. Dies
# when the frontmatter cannot be read, so a broken note is never taken for one
# with no status.
props() {
  local file="$vault/$1" json
  [ "$(head -n1 "$file" 2>/dev/null)" = "---" ] || { echo '{}'; return; }
  json="$(yq --front-matter=extract -o=json -I0 '. // {}' "$file" 2>/dev/null)" || die "cannot read the properties of $1"
  jq -c 'if type == "object" then . else {} end' <<<"$json" 2>/dev/null || die "cannot read the properties of $1"
}

# Replace a vault file with what a command prints: write_note <vault-path> <cmd...>.
# The output goes to a hidden temp file in the same folder, which Obsidian
# ignores, and is renamed over the note only when the command succeeds.
write_note() {
  local file="$vault/$1" tmp
  shift
  mkdir -p "$(dirname "$file")"
  tmp="$(dirname "$file")/.$(basename "$file").$$.tmp"
  if "$@" >"$tmp" && [ -s "$tmp" ]; then
    mv -f "$tmp" "$file"
  else
    rm -f "$tmp"
    die "could not write ${file#"$vault"/}"
  fi
}

# Set properties on a note: set_props <vault-path> <name> <value> [<name> <value> ...].
# Values are written as Obsidian writes them: a wikilink double-quoted, a
# "YYYY-MM-DD HH:MM:SS" stamp unquoted, anything else as a string.
set_props() {
  local note="$1" expr="" i=0 name value
  shift
  [ "$(head -n1 "$vault/$note" 2>/dev/null)" = "---" ] || die "note has no frontmatter: $note"
  while [ "$#" -ge 2 ]; do
    name="$1" value="$2"
    shift 2
    [[ "$name" =~ ^[A-Za-z][A-Za-z0-9_-]*$ ]] || die "bad property name: $name"
    export "LAB_V$i=$value"
    expr+="${expr:+ | }.\"$name\" = strenv(LAB_V$i)"
    if [[ "$value" == "[["* ]]; then
      expr+=" | .\"$name\" style=\"double\""
    elif [[ "$value" =~ ^[0-9]{4}-[0-9]{2}-[0-9]{2}\ [0-9]{2}:[0-9]{2}:[0-9]{2}$ ]]; then
      expr+=" | .\"$name\" tag=\"!!timestamp\""
    fi
    i=$((i + 1))
  done
  [ "$#" -eq 0 ] || die "set_props needs name/value pairs"
  write_note "$note" yq --front-matter=process "$expr" "$vault/$note"
}

now() {
  date '+%Y-%m-%d %H:%M:%S'
}

# --- The Brief folders under .pipeline/ and their index.

# brief_dir_name <brief-vault-path>: the Brief's folder name under .pipeline/,
# from its title: lower case, each run of other characters one hyphen, none at
# either end. ship-spec's lib.sh run_dir names it the same way; keep the two in
# step.
brief_dir_name() {
  basename "$1" .md | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g'
}

# The index of every Brief that started in this checkout, for tools that clean
# .pipeline/ up: one JSON object per line, one line per Brief, in start order.
#   dir         the Brief's folder name: .pipeline/<dir>/, or .pipeline/archive/<dir>/
#               once archived
#   brief       the Brief's vault path, briefs/<project>/<Title>.md
#   done        true once set-status.sh set the Brief done
#   archived    true once its folder moved to .pipeline/archive/<dir>/. The
#               ship-brief scripts never set it: whatever archives the folder does,
#               with archivedAt
#   startedAt, doneAt, archivedAt
#               ISO 8601 times with the UTC offset; null until it happens
#               (startedAt is null for a Brief that started before the index)
index="$repo/.pipeline/index.jsonl"

iso_now() {
  date '+%Y-%m-%dT%H:%M:%S%z' | sed -E 's/([0-9]{2})$/:\1/'
}

# index_update <jq-filter> [jq options...]: rewrite the index through a filter
# over the array of its rows. The new index is written to a temp file and
# renamed over the old one, so a reader never sees half of it.
index_update() {
  local filter="$1" tmp rows
  shift
  mkdir -p "$repo/.pipeline"
  rows="$(cat "$index" 2>/dev/null || true)"
  tmp="$index.$$.tmp"
  if jq -c -s "$@" "$filter | .[]" <<<"$rows" >"$tmp"; then
    mv -f "$tmp" "$index"
  else
    rm -f "$tmp"
    die "could not update ${index#"$repo"/}"
  fi
}

# index_start <brief-vault-path>: create the Brief's folder and its index row,
# not done and not archived. A Brief already in the index keeps its row. Dies
# when another Brief's title gives the same folder name.
index_start() {
  local dir
  dir="$(brief_dir_name "$1")"
  [ -n "$dir" ] || die "the Brief's title gives no folder name: $1"
  index_update '
    if any(.[]; .dir == $dir and .brief != $brief) then
      error("folder .pipeline/\($dir)/ already belongs to another Brief")
    elif any(.[]; .brief == $brief) then .
    else . + [{dir: $dir, brief: $brief, done: false, archived: false,
               startedAt: $now, doneAt: null, archivedAt: null}]
    end' --arg dir "$dir" --arg brief "$1" --arg now "$(iso_now)"
  mkdir -p "$repo/.pipeline/$dir"
}

# index_done <brief-vault-path>: mark the Brief's row done. A Brief with no row,
# started before the index existed, gets one with no startedAt.
index_done() {
  index_update '
    if any(.[]; .brief == $brief) then
      map(if .brief == $brief then .done = true | .doneAt = $now else . end)
    else . + [{dir: $dir, brief: $brief, done: true, archived: false,
               startedAt: null, doneAt: $now, archivedAt: null}]
    end' --arg dir "$(brief_dir_name "$1")" --arg brief "$1" --arg now "$(iso_now)"
}
