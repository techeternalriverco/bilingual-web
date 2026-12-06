#!/usr/bin/env bash
# List the components a change touched, with each one's current version.
# A component is the directory of a version file named by a version_file= line
# in SETTINGS.conf at the repo root. It changed when <start>..HEAD lists a file
# in its directory outside any briefs/, specs/, todos/, backlog/, or docs/
# folder. A file inside a nested component counts only for the nested one.
# Prints one line per changed component: "<version-file>\t<current version>".
# When there is nothing to release it prints one "No version bump: ..." line
# instead. Changes nothing.
# Usage: changed-components.sh <start>   (run inside the repo)
set -uo pipefail

die() { printf 'changed-components: %s\n' "$*" >&2; exit 1; }

start="${1:-}"
[ -n "$start" ] || { echo "usage: changed-components.sh <start>" >&2; exit 2; }
repo="$(git rev-parse --show-toplevel 2>/dev/null)" || die "not inside a git repo"
git -C "$repo" rev-parse --verify --quiet "$start^{commit}" >/dev/null || die "no such commit: $start"

files=()
if [ -f "$repo/SETTINGS.conf" ]; then
  while IFS= read -r line; do files+=("$line"); done \
    < <(sed -nE 's/^version_file=([^[:space:]#]+)[[:space:]]*$/\1/p' "$repo/SETTINGS.conf")
fi
if [ "${#files[@]}" -eq 0 ]; then
  echo 'No version bump: `version_file` is not set'
  exit 0
fi

dirs=() versions=() changed=()
for f in "${files[@]}"; do
  [ -f "$repo/$f" ] || die "version file does not exist: $f"
  if [ "$(basename "$f")" = package.json ]; then
    v="$(jq -r '.version // empty' "$repo/$f" 2>/dev/null)"
  else
    v="$(sed -n 1p "$repo/$f" | tr -d '[:space:]')"
  fi
  [[ "$v" =~ ^(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)\.(0|[1-9][0-9]*)$ ]] || die "no X.Y.Z version in $f: '${v}'"
  dirs+=("$(dirname "$f")"); versions+=("$v"); changed+=(0)
done

while IFS= read -r path; do
  [ -n "$path" ] || continue
  case "/$(dirname "$path")/" in
    */briefs/*|*/specs/*|*/todos/*|*/backlog/*|*/docs/*) continue ;;
  esac
  # The deepest component whose directory holds the file owns it.
  best=-1 bestlen=-1 i=0
  while [ "$i" -lt "${#dirs[@]}" ]; do
    d="${dirs[$i]}" len=-1
    if [ "$d" = . ]; then
      len=0
    elif [ "${path#"$d"/}" != "$path" ]; then
      len="${#d}"
    fi
    if [ "$len" -gt "$bestlen" ]; then best="$i" bestlen="$len"; fi
    i=$((i + 1))
  done
  if [ "$best" -ge 0 ]; then changed[$best]=1; fi
done < <(git -C "$repo" diff --name-only "$start..HEAD")

any=0 i=0
while [ "$i" -lt "${#files[@]}" ]; do
  if [ "${changed[$i]}" -eq 1 ]; then
    printf '%s\t%s\n' "${files[$i]}" "${versions[$i]}"
    any=1
  fi
  i=$((i + 1))
done
[ "$any" -eq 1 ] || echo "No version bump: no component changed"
