#!/usr/bin/env bash
# Add a release to a component's CHANGELOG.md, the file beside its version
# file. The release takes the version the version file holds now, so run
# set-version.sh first. It writes the heading with today's date, your entry,
# and the closing "Brief:" or "Commits:" line, above every older release, and
# creates the changelog when it is missing. Older releases are never touched.
# The entry file holds only the groups and their lines, for example:
#   ### Added
#
#   - The popup shows the version of the loaded build.
# Groups come in this order: Added, Changed, Deprecated, Removed, Fixed, Security.
# Prints the changelog path.
# Usage: add-release.sh <version-file> <entry-file> (--brief <title> | --commits <range>)
set -uo pipefail

die() { printf 'add-release: %s\n' "$*" >&2; exit 1; }
usage() { echo "usage: add-release.sh <version-file> <entry-file> (--brief <title> | --commits <range>)" >&2; exit 2; }

file="${1:-}" entry="${2:-}" flag="${3:-}" value="${4:-}"
[ -n "$file" ] && [ -n "$entry" ] && [ -n "$flag" ] && [ -n "$value" ] || usage
case "$flag" in
  --brief) closing="Brief: $value" ;;
  --commits) closing="Commits: \`$value\`" ;;
  *) usage ;;
esac
[ -f "$file" ] || die "no such version file: $file"
[ -f "$entry" ] || die "no such entry file: $entry"

if [ "$(basename "$file")" = package.json ]; then
  version="$(jq -r '.version // empty' "$file" 2>/dev/null)"
else
  version="$(sed -n 1p "$file" | tr -d '[:space:]')"
fi
[[ "$version" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || die "no X.Y.Z version in $file: '${version}'"

# The entry: only known groups, in order, each with at least one line.
problems="$(awk '
  BEGIN { split("Added Changed Deprecated Removed Fixed Security", names, " "); for (i in names) order[names[i]] = i }
  /^## / { print "an entry holds no \"## \" heading: " $0; next }
  /^### / {
    if (group != "" && lines == 0) print "the group \"" group "\" has no line"
    group = substr($0, 5); sub(/[[:space:]]+$/, "", group); lines = 0
    if (!(group in order)) { print "unknown group: " group; next }
    if (order[group] <= last) print "the group \"" group "\" is out of order or repeated"
    last = order[group]; groups++; next
  }
  /^- [^[:space:]]/ { if (group == "") print "a line comes before any group: " $0; lines++; next }
  /^(Brief|Commits):/ { print "leave out the closing line; the script writes it: " $0 }
  END {
    if (group != "" && lines == 0) print "the group \"" group "\" has no line"
    if (groups == 0) print "the entry has no group, such as \"### Added\""
  }
' "$entry")"
[ -z "$problems" ] || die "the entry file is not a release entry:
$problems"

log="$(dirname "$file")/CHANGELOG.md"
if [ ! -f "$log" ]; then
  printf '# Changelog\n\nAll notable changes to this component, newest first. One release per delivered change; versions are MAJOR.MINOR.PATCH, and each entry says what users can see.\n' >"$log"
fi
grep -qF "## [$version]" "$log" && die "$log already has a release $version"

body="$(mktemp)" tmp="$(mktemp "${log}.XXXXXX")" || exit 1
trap 'rm -f "$body" "$tmp"' EXIT
{
  printf '## [%s] - %s\n\n' "$version" "$(date +%F)"
  # The entry without blank lines at its start or end.
  awk 'NF { for (i = 0; i < blank; i++) print ""; blank = 0; print; started = 1; next } started { blank++ }' "$entry"
  printf '\n%s\n' "$closing"
} >"$body"

if grep -q '^## \[' "$log"; then
  awk -v body="$body" '
    !done && /^## \[/ { while ((getline line < body) > 0) print line; print ""; done = 1 }
    { print }
  ' "$log" >"$tmp"
else
  { awk 'NF { for (i = 0; i < blank; i++) print ""; blank = 0; print; next } { blank++ }' "$log"; echo; cat "$body"; } >"$tmp"
fi
mv "$tmp" "$log" || exit 1
printf '%s\n' "$log"
