#!/usr/bin/env bash
# Create the next Ticket file in a sequence, with every required field in
# place and a "<fill in: ...>" note where you write. Numbers it after the
# Tickets already there, names it NN-<slug>.md from the title, and creates the
# folder when it is missing. Refuses a sixth Ticket. Prints the new path.
# verify-tickets.sh rejects a Ticket that still holds a "<fill in:" note.
# Usage: new-ticket.sh <ticket-dir> <title>
set -uo pipefail

die() { printf 'new-ticket: %s\n' "$*" >&2; exit 1; }

dir="${1:-}" title="${2:-}"
[ -n "$dir" ] && [ -n "$title" ] || { echo "usage: new-ticket.sh <ticket-dir> <title>" >&2; exit 2; }

slug="$(printf '%s' "$title" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g' | cut -c1-40 | sed -E 's/-+$//')"
[ -n "$slug" ] || die "the title has no letters or digits: $title"

count=0
if [ -d "$dir" ]; then
  for f in "$dir"/[0-9][0-9]-*.md; do
    if [ -e "$f" ]; then count=$((count + 1)); fi
  done
fi
[ "$count" -lt 5 ] || die "the sequence already holds 5 Tickets: $dir"
nn="$(printf %02d $((count + 1)))"
path="${dir%/}/$nn-$slug.md"
[ ! -e "$path" ] || die "already exists: $path"
mkdir -p "$dir" || exit 1

cat >"$path" <<TICKET
Status: ready_for_agent
# $nn: $title

**What to build:** <fill in: the behaviour this Ticket makes work, from the user's perspective>

**Source:** <fill in: the Spec or plan path, issue reference, or conversation topic>

**Covers:** <fill in: the Spec's User Story numbers; delete this line when the source is not a Spec>

**Blocked by:** <fill in: the numbers of earlier Tickets, or "None (can start immediately)">

- [ ] <fill in: an acceptance criterion; add one line per criterion>

**Validation:** <fill in: each command in backticks, and what it verifies>
TICKET
printf '%s\n' "$path"
