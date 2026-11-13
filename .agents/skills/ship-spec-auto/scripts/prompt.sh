#!/usr/bin/env bash
# Submit a prompt to an agent and make sure it starts working on it.
# Usage: prompt.sh <target> <text> [<status-file>]
#   <target>: an agent name or pane id. <status-file>: a run's status file,
#   which gets a [stalled] line when the prompt never takes.
# `herdr agent prompt` writes the text and Enter, but that alone does not prove
# the agent took it: sometimes the text sits in the input box unsent. With
# --wait, Herdr reports agent_prompt_stalled when the agent shows no activity
# within five seconds. Then this script presses Enter again, at most twice,
# and never sends the text again, so the agent cannot receive it twice: an
# Enter on an empty input box does nothing.
# Exits 0 once the agent is working or blocked, 1 otherwise.
source "$(dirname "$0")/lib.sh"
command -v herdr >/dev/null || die "herdr is required"

target="${1:-}" text="${2:-}" status_file="${3:-}"
[ -n "$target" ] && [ -n "$text" ] || die "usage: prompt.sh <target> <text> [<status-file>]"

if out="$(herdr agent prompt "$target" "$text" --wait --until working --until blocked --timeout 20000 2>&1)"; then
  exit 0
fi
case "$out" in
  *agent_prompt_stalled* | *'"code":"timeout"'*) ;;
  # Rejected before any input was sent (agent_blocked, agent_not_found, ...).
  *) die "prompt to $target failed: $out" ;;
esac

for _ in 1 2; do
  herdr agent send-keys "$target" Enter >/dev/null 2>&1 || true
  if herdr agent wait "$target" --until working --until blocked --timeout 5000 >/dev/null 2>&1; then
    exit 0
  fi
done

summary="$(printf '%s' "$text" | tr '\n' ' ' | cut -c1-120)"
[ -n "$status_file" ] && printf -- '- %s [stalled] %s did not start on: %s\n' "$(date '+%F %T')" "$target" "$summary" >>"$status_file"
herdr notification show "ship-spec-auto: prompt stalled" --body "$target did not start on: $summary" >/dev/null 2>&1 || true
die "prompt to $target stalled: the text may sit unsent in its input box"
