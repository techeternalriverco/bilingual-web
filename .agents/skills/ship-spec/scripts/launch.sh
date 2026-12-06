#!/usr/bin/env bash
# Stage launch: create the Spec's Orca worktree and its run folder,
# .pipeline/<Brief folder>/<Spec folder>/ with the env file run.env and the
# status file status.md, then start the Implement worker.
# Usage: launch.sh <spec-path> <brief-path>   (run from the main checkout)
# Prints "env=<env-file>", "status=<status-file>", and "worktree=<path>".
# Exit codes: 0 launched; 1 a precondition or the worktree's creation failed
# (no env file is written); 2 the Implement worker did not start: the
# worktree, branch, and env file stay, and the status file's last entry is a
# fail. Recover with spawn.sh <env-file> implement, never by launching again:
# the branch exists.
source "$(dirname "$0")/lib.sh"
require_orca

spec="${1:-}" brief="${2:-}"
[ -n "$spec" ] && [ -n "$brief" ] || die "usage: launch.sh <spec-path> <brief-path>"
main="$(git rev-parse --show-toplevel)"
cd "$main"
# check.sh is the one definition of the preconditions; it prints the Spec's
# path from the repo root, the ship branch, the Brief's absolute path in the
# laboratory vault, the implement agent and model, the folder of the Tickets the
# Firstmate already committed, and the review agent and model.
checked="$("$SCRIPTS_DIR/check.sh" "$spec" "$brief")" || exit 1
IFS=$'\t' read -r spec target brief implement_agent implement_model todo_dir review_agent review_model <<<"$checked"

slug="$(slugify "$(basename "$spec" .md)" | cut -c1-24 | sed -E 's/-+$//')"
[[ "$slug" =~ ^[a-z] ]] || slug="s-$slug"
# The label names the worktree and the workers in Orca.
label="$(slugify "$(basename "$main")")-$slug"
branch="ship/$slug"
git show-ref --verify --quiet "refs/heads/$branch" && die "branch already exists: $branch"
# Every file of this run lives in its own folder, under its Brief's folder.
run_dir="$(run_dir "$main" "$brief" "$spec")"
[ ! -e "$run_dir/run.env" ] || die "run folder already in use: $run_dir"

# Orca creates the worktree, as a child of the main checkout, on the exact
# commit the Spec and its Tickets are committed at.
spec_sha="$(git rev-parse HEAD)"
created="$("$ORCA" worktree create --environment local --name "$label" --branch "$branch" --base-branch "$spec_sha" \
  --parent-worktree "path:$main" --json 2>&1)" || die "orca worktree create failed: $created"
worktree="$(jq -r '.result.worktree.path // empty' <<<"$created" 2>/dev/null || true)"
[ -n "$worktree" ] && [ -d "$worktree" ] || die "orca worktree create returned no worktree: $created"
[ "$(git -C "$worktree" rev-parse HEAD)" = "$spec_sha" ] || die "worktree $worktree is not at $spec_sha"

mkdir -p "$run_dir"
env_file="$run_dir/run.env"
status_file="$run_dir/status.md"
cat >"$env_file" <<ENV
SLUG=$(printf %q "$slug")
RUN_DIR=$(printf %q "$run_dir")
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
REVIEW_AGENT=$(printf %q "$review_agent")
REVIEW_MODEL=$(printf %q "$review_model")
STATUS_FILE=$(printf %q "$status_file")
ENV
printf '# ship-spec %s\n\nSpec: %s @ %s\nBrief: %s\n\n' "$slug" "$spec" "$spec_sha" "$brief" >"$status_file"
STATUS_FILE="$status_file"
log info "Launched: worktree $worktree, branch $branch"

# From here the worktree and branch exist, so launching again is refused. A
# failed start is logged as [fail], which ship-brief's next.sh reads as the
# Firstmate's move, with the one recovery that works.
if ! "$SCRIPTS_DIR/spawn.sh" "$env_file" implement; then
  log fail "The Implement worker did not start; recover with spawn.sh $env_file implement, never by launching again"
  printf 'env=%s\nstatus=%s\nworktree=%s\n' "$env_file" "$status_file" "$worktree" >&2
  fail 2 "the Implement worker did not start; run spawn.sh $env_file implement"
fi
printf 'env=%s\nstatus=%s\nworktree=%s\n' "$env_file" "$status_file" "$worktree"
