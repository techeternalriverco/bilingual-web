#!/usr/bin/env bash
# Print a Brief's folder in the main checkout, .pipeline/<Brief folder>/,
# creating it when it is missing. It holds the Firstmate's working files for
# that Brief, such as the report body, and one folder per Spec run, which
# ship-spec's launch.sh creates in it.
# The folder is named for the Brief's title, as lib.sh brief_dir_name says.
# Usage: brief-dir.sh <brief>
set -euo pipefail
source "$(dirname "$0")/lib.sh"

[ -n "${1:-}" ] && [ "$#" -eq 1 ] || die "usage: brief-dir.sh <brief>"
note="$(brief_path "$1")"
name="$(brief_dir_name "$note")"
[ -n "$name" ] || die "the Brief's title gives no folder name: $note"
dir="$repo/.pipeline/$name"
mkdir -p "$dir"
printf '%s\n' "$dir"
