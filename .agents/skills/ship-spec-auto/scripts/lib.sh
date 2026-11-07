# Shared helpers for ship-spec-auto scripts. Source, do not execute.
set -euo pipefail

SCRIPTS_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"

die() {
  printf 'ship-spec-auto: %s\n' "$*" >&2
  exit 1
}

require_herdr() {
  [ "${HERDR_ENV:-}" = 1 ] || die "not running inside a Herdr pane"
  command -v jq >/dev/null || die "jq is required"
}

load_env() {
  [ -f "${1:-}" ] || die "env file not found: ${1:-<none>}"
  ENV_FILE="$(cd "$(dirname "$1")" && pwd)/$(basename "$1")"
  # shellcheck disable=SC1090
  source "$ENV_FILE"
}

# Wait until a pane's only foreground process is its shell, so `herdr agent
# start` does not hit startup work (e.g. `brew shellenv`) and fail with
# agent_pane_busy. Requires two consecutive idle reads; gives up after ~30s.
wait_shell_ready() {
  local pane="$1" idle=0 i
  for ((i = 0; i < 60; i++)); do
    if herdr pane process-info --pane "$pane" | jq -e '
        .result.process_info as $p
        | ($p.foreground_processes | length) == 1
          and $p.foreground_processes[0].pid == $p.shell_pid' >/dev/null; then
      idle=$((idle + 1))
      [ "$idle" -ge 2 ] && return 0
    else
      idle=0
    fi
    sleep 0.5
  done
  return 1
}
