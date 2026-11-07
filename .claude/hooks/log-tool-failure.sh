#!/usr/bin/env bash
# PostToolUseFailure hook: append one JSON line per failed tool call to this
# repo's .logs/tool-failures.jsonl (gitignored), so recurring agent failures in
# this repo can be found and fixed. A worktree logs to its main checkout, which
# outlives it. Skips user interrupts. Never blocks the session: errors exit 0.
input="$(cat)"
cwd="$(jq -r '.cwd // empty' <<<"$input" 2>/dev/null)"
common="$(git -C "${cwd:-$CLAUDE_PROJECT_DIR}" rev-parse --path-format=absolute --git-common-dir 2>/dev/null)" || exit 0
log="$(dirname "$common")/.logs/tool-failures.jsonl"

mkdir -p "$(dirname "$log")" 2>/dev/null || exit 0
jq -c --arg ts "$(date -u +%FT%TZ)" --arg pane "${HERDR_PANE_ID:-}" '
  select(.is_interrupt != true)
  | {
      ts: $ts,
      session_id,
      cwd,
      pane: $pane,
      tool_name,
      input: (.tool_input | tostring | .[0:500]),
      error: ((.error // "") | .[0:1000])
    }' <<<"$input" >>"$log" 2>/dev/null
exit 0
