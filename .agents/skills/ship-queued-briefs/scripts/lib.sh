# Shared by the ship-queued-briefs scripts. The repo is the checkout this skill
# is installed in: <repo>/.agents/skills/ship-queued-briefs/scripts/lib.sh.
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/../../../.." && pwd)"
queue="$repo/.pipeline/briefs.jsonl"

die() {
  printf '%s: %s\n' "$(basename "$0" .sh)" "$*" >&2
  exit 1
}

# The latest state of a Brief in the queue, empty when it has none.
latest_state() {
  [ -f "$queue" ] || return 0
  jq -rs --arg b "$1" 'map(select(.brief == $b)) | last | .state // empty' "$queue"
}
