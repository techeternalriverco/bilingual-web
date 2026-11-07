#!/usr/bin/env bash
# Remove the worktree, branch, and tab after a verified merge. Closing the tab
# ends the calling session, so this must be the final action.
# Usage: cleanup.sh <env-file>
source "$(dirname "$0")/lib.sh"
require_herdr
load_env "${1:-}"
cd "$MAIN"

git merge-base --is-ancestor "$BRANCH" "$TARGET" || die "$BRANCH is not merged into $TARGET"
git worktree remove "$WORKTREE"
git branch -d "$BRANCH"
"$SCRIPTS_DIR/report.sh" "$ENV_FILE" done "Merged into $TARGET at $(git rev-parse --short "$TARGET"); worktree and branch removed"
herdr tab close "$TAB" >/dev/null
