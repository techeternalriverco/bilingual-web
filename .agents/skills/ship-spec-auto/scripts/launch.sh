#!/usr/bin/env bash
# Stage launch: create the worktree, env file, and Herdr tab, then start the planner.
# Usage: launch.sh <spec-path> <brief-path>   (run from the main checkout)
source "$(dirname "$0")/lib.sh"
require_herdr
[ -n "${HERDR_WORKSPACE_ID:-}" ] || die "HERDR_WORKSPACE_ID is not set"

spec="${1:-}" brief="${2:-}"
[ -n "$spec" ] && [ -n "$brief" ] || die "usage: launch.sh <spec-path> <brief-path>"
main="$(git rev-parse --show-toplevel)"
cd "$main"
# check.sh is the one definition of the preconditions; it prints the Spec's
# path from the repo root, the Brief's absolute path in the laboratory vault,
# the ship branch, the implement agent, and project= for the Firstmate's name.
checked="$("$SCRIPTS_DIR/check.sh" "$spec" "$brief")" || exit 1
IFS=$'\t' read -r spec target brief implement_agent implement_model project <<<"$checked"

slug="$(basename "$spec" .md | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g' | cut -c1-24 | sed -E 's/-+$//')"
[[ "$slug" =~ ^[a-z] ]] || slug="s-$slug"
# Herdr tab and agent names are global across workspaces, so prefix them with the repo.
label="$(basename "$main" | tr '[:upper:]' '[:lower:]' | sed -E 's/[^a-z0-9]+/-/g; s/^-+|-+$//g')-$slug"
branch="ship/$slug"
git show-ref --verify --quiet "refs/heads/$branch" && die "branch already exists: $branch"
worktree="$(dirname "$main")/$(basename "$main")-worktrees/$slug"
[ -e "$worktree" ] && die "worktree path already exists: $worktree"

# Tickets go in the todos/ directory beside the spec's specs/ directory.
case "$spec" in
  */specs/*) prefix="${spec%%specs/*}" ;;
  specs/*) prefix="" ;;
  *) die "spec must live under a specs/ directory: $spec" ;;
esac
todo_dir="${prefix}todos/$(date +%F)/$slug"

spec_sha="$(git rev-parse HEAD)"
git worktree add -b "$branch" "$worktree" "$spec_sha"

mkdir -p "$main/.pipeline"
env_file="$main/.pipeline/$slug.env"
status_file="$main/.pipeline/$slug.md"
# Open the tab in the caller's workspace, not whichever workspace has UI focus.
tab_json="$(herdr tab create --workspace "$HERDR_WORKSPACE_ID" --cwd "$worktree" --label "$label" --no-focus)"
tab="$(jq -r '.result.tab.tab_id' <<<"$tab_json")"
root_pane="$(jq -r '.result.root_pane.pane_id' <<<"$tab_json")"

cat >"$env_file" <<ENV
SLUG=$(printf %q "$slug")
LABEL=$(printf %q "$label")
MAIN=$(printf %q "$main")
WORKTREE=$(printf %q "$worktree")
BRANCH=$(printf %q "$branch")
TARGET=$(printf %q "$target")
SPEC=$(printf %q "$spec")
SPEC_SHA=$(printf %q "$spec_sha")
BRIEF=$(printf %q "$brief")
TODO_DIR=$(printf %q "$todo_dir")
IMPLEMENT_AGENT=$(printf %q "$implement_agent")
IMPLEMENT_MODEL=$(printf %q "$implement_model")
STATUS_FILE=$(printf %q "$status_file")
TAB=$(printf %q "$tab")
FIRSTMATE_PANE=$(printf %q "$HERDR_PANE_ID")
FIRSTMATE_AGENT=$(printf %q "fm-$project")
ENV
printf '# ship-spec-auto %s\n\nSpec: %s @ %s\nBrief: %s\n\n' "$slug" "$spec" "$spec_sha" "$brief" >"$status_file"

"$SCRIPTS_DIR/spawn.sh" "$env_file" plan "$root_pane"
"$SCRIPTS_DIR/report.sh" "$env_file" info "Launched: tab $tab, worktree $worktree"
printf 'tab=%s\nstatus=%s\n' "$label" "$status_file"
