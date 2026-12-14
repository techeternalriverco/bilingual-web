#!/usr/bin/env bash
# Finalize one reported delivery under the project's exclusive Firstmate slot.
set -euo pipefail
fail() { printf '%s\n' "$*" >&2; exit 1; }
[[ $# == 3 ]] || fail 'Usage: finish.sh <github-issue-url> <full-delivered-sha> (--no-manual-checks|--await-verification)'
url=$1 sha=$2 mode=${3#--}
case $3 in --no-manual-checks|--await-verification) ;; *) fail 'Specify one manual-check decision.' ;; esac
[[ $sha =~ ^[0-9a-f]{40}$ ]] || fail 'Expected a full lowercase commit SHA.'
[[ $url =~ ^https://github\.com/([A-Za-z0-9_.-]+/[A-Za-z0-9_.-]+)/issues/([1-9][0-9]*)$ ]] || fail 'Expected a github.com issue URL.'
repo=${BASH_REMATCH[1]} number=${BASH_REMATCH[2]}
export GH_HOST=github.com
cd "$(git rev-parse --show-toplevel)"
origin=$(git remote get-url origin)
case ${origin%.git} in "git@github.com:$repo"|"https://github.com/$repo"|"ssh://git@github.com/$repo") ;; *) fail 'Issue does not match origin.' ;; esac
target=$(awk -F= '/^target=/{print substr($0,8)}' SETTINGS.conf)
[[ $target != main ]] && git check-ref-format --branch "$target" >/dev/null || fail 'Invalid ship branch.'
api="repos/$repo"
# Accept a later branch tip on retry, but never a SHA absent from the ship branch.
branch=$(jq -rn --arg b "$target" '$b|@uri')
comparison=$(gh api "$api/compare/$sha...$branch" --jq .status)
case $comparison in identical|ahead) ;; *) fail 'Delivered SHA is not on the remote ship branch.' ;; esac
labels=$(gh api --paginate --slurp "$api/labels?per_page=100")
jq -e '(["firstmate:ready","firstmate:doing","firstmate:done","needs-verification"] - [ .[][] .name ]) == []' <<<"$labels" >/dev/null || fail 'Missing repository workflow labels.'
actor=$(gh api user --jq .login)
comments=$(gh api --paginate --slurp "$api/issues/$number/comments?per_page=100")
jq -e --arg who "$actor" --arg record "<!-- firstmate:finish $sha $mode -->" '
  [ .[][] | select(.user.login == $who) | .body | split("\n") | select(index("<!-- firstmate:ship-issue -->")) ]
  | length == 1 and ([.[0][]? | select(startswith("<!-- firstmate:finish "))] == [$record])' <<<"$comments" >/dev/null || fail 'Expected one matching delivery record in your Firstmate progress comment.'
read_state() {
  local data
  data=$(gh api "$api/issues/$number") || return 1
  jq -er 'select(has("pull_request")|not) | [.state, ([.labels[].name | select(startswith("firstmate:") or . == "needs-verification")] | sort | join(","))] | join(":")' <<<"$data"
}
state=$(read_state)
if [[ $state == open:firstmate:doing ]]; then
  args=(--remove-label firstmate:doing --add-label firstmate:done)
  if [[ $mode == await-verification ]]; then args+=(--add-label needs-verification); fi
  gh issue edit "$url" "${args[@]}" >/dev/null
  state=$(read_state)
fi
case "$mode/$state" in
  no-manual-checks/open:firstmate:done) gh issue close "$url" >/dev/null; state=$(read_state) ;;
  *) ;;
esac
case "$mode/$state" in
  no-manual-checks/closed:firstmate:done|await-verification/open:firstmate:done,needs-verification) printf '%s %s\n' "$url" "$state" ;;
  *) fail "Unexpected issue state: $state. Inspect before retrying." ;;
esac
