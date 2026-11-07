#!/usr/bin/env bash
# Record follow-up work (baseline smells, untested paths) in an append-only
# JSONL file, by convention <component>/backlog/backlog.jsonl beside specs/.
# A record's state is its first line merged with every later line for its id.
# Usage:
#   backlog.sh add <backlog-file> <slug> <smell|untested> <summary> <detail>
#       [--smell <name>] [--file <path>]... [--spec <path>] [--merge <sha>]
#     Appends one open record; prints its id (<date>-<slug>-NN).
#   backlog.sh status <backlog-file> <id> <open|specced|fixed|wontfix> <ref>
#     ref: the Spec path (specced), the merge sha (fixed), or the reason (wontfix).
#   backlog.sh list <backlog-file> [status]
#     Prints each record's current state, optionally only those with that status.
set -euo pipefail

die() {
  printf 'backlog: %s\n' "$*" >&2
  exit 1
}

command -v jq >/dev/null || die "jq is required"

current() {
  jq -sc 'group_by(.id) | map(add) | sort_by(.id) | .[]' "$1"
}

case "${1:-}" in
  add)
    file="${2:-}" slug="${3:-}" kind="${4:-}" summary="${5:-}" detail="${6:-}"
    [ -n "$file" ] && [ -n "$slug" ] || die "backlog file and slug are required"
    case "$kind" in smell|untested) ;; *) die "kind must be smell or untested" ;; esac
    [ -n "$summary" ] && [ -n "$detail" ] || die "summary and detail are required"
    shift 6
    smell="" spec="" merge="" files=()
    while [ $# -gt 0 ]; do
      case "$1" in
        --smell) smell="${2:-}"; shift 2 ;;
        --file) files+=("${2:-}"); shift 2 ;;
        --spec) spec="${2:-}"; shift 2 ;;
        --merge) merge="${2:-}"; shift 2 ;;
        *) die "unknown option: $1" ;;
      esac
    done
    mkdir -p "$(dirname "$file")"
    touch "$file"
    base="$(date +%F)-$slug"
    n="$(jq -rs --arg b "$base-" 'map(.id | select(startswith($b))) | unique | length' "$file")"
    id="$(printf '%s-%02d' "$base" "$((n + 1))")"
    jq -nc --arg id "$id" --arg ts "$(date -u +%FT%TZ)" --arg kind "$kind" --arg smell "$smell" \
      --arg summary "$summary" --arg detail "$detail" --arg spec "$spec" --arg merge "$merge" \
      --args '{id: $id, ts: $ts, kind: $kind, smell: $smell, summary: $summary, detail: $detail,
        files: $ARGS.positional, source: {spec: $spec, merge: $merge}, status: "open", ref: ""}' \
      ${files[@]+"${files[@]}"} >>"$file"
    echo "$id"
    ;;
  status)
    file="${2:-}" id="${3:-}" state="${4:-}" ref="${5:-}"
    [ -f "$file" ] || die "backlog not found: ${file:-<none>}"
    case "$state" in open|specced|fixed|wontfix) ;; *) die "status must be open, specced, fixed, or wontfix" ;; esac
    [ -n "$ref" ] || [ "$state" = open ] || die "ref is required for $state"
    jq -es --arg id "$id" 'any(.[]; .id == $id)' "$file" >/dev/null || die "no record with id $id in $file"
    # `updated`, not `ts`, so merging the lines keeps the record's creation time.
    jq -nc --arg id "$id" --arg updated "$(date -u +%FT%TZ)" --arg status "$state" --arg ref "$ref" \
      '{id: $id, updated: $updated, status: $status, ref: $ref}' >>"$file"
    ;;
  list)
    file="${2:-}" state="${3:-}"
    [ -f "$file" ] || die "backlog not found: ${file:-<none>}"
    if [ -n "$state" ]; then
      current "$file" | jq -c --arg s "$state" 'select(.status == $s)'
    else
      current "$file"
    fi
    ;;
  *) die "usage: backlog.sh <add|status|list> ..." ;;
esac
