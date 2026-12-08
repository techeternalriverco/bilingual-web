Status: in_progress
# 03: Add pre-commit hook and linting docs

**What to build:** Add an executable `.githooks/pre-commit` hook based on `/Users/lesterlee/Developer/project-template/.githooks/pre-commit` registering the root package (`check_biome_package . "pnpm install"`), add the verbatim `Linting and Pre-Commit` section from `/Users/lesterlee/Developer/project-template/AGENTS.md` to `AGENTS.md`, document `pnpm lint` and `pnpm lint:fix` in `README.md`, and verify all pre-commit behaviors including staged-file filtering, check-only non-mutation, and clean worktree fail-fast behavior without `node_modules`.

**Source:** `specs/2026-12-08/enforce-lint-and-formatt.md`

**Covers:** `#3, #4, #5`

**Blocked by:** `02`

- [x] `.githooks/pre-commit` exists, is executable (`chmod +x`), passes `bash -n .githooks/pre-commit`, is Bash 3.2 compatible, and registers the root package via `check_biome_package . "pnpm install"`.
- [x] In a git checkout with `git config --local core.hooksPath .githooks`, staging a code file with an intentional lint or formatting violation causes `git commit` to fail with a clear error message and leaves the working tree unmodified; fixing the violation and re-staging allows `git commit` to succeed.
- [x] In a clean temporary git worktree without `node_modules`, committing a Markdown-only change (or `skills-lock.json`) succeeds with exit code 0, whereas staging a JavaScript/TypeScript source file fails fast with a clear message instructing to run `pnpm install` (and the temporary worktree/branch is cleaned up after verification).
- [x] `AGENTS.md` contains the `Linting and Pre-Commit` section from `/Users/lesterlee/Developer/project-template/AGENTS.md` word for word.
- [x] `README.md` documents `pnpm lint` and `pnpm lint:fix` in its Develop section alongside `pnpm compile`, `pnpm test`, and `pnpm check:zip`.

**Validation:**
- `test -x .githooks/pre-commit && bash -n .githooks/pre-commit` — verifies the hook is executable and syntactically valid Bash.
- `pnpm lint` — verifies repository-wide lint and formatting still exit 0 after all changes.
- Verify hook behavior in a temporary git worktree (with `git config --local core.hooksPath .githooks`, cleaned up afterward): (a) with `node_modules` linked/available, committing a staged code file with a lint/format violation fails without modifying the working tree, and succeeds once fixed and re-staged; (b) without `node_modules`, committing a Markdown-only change (or `skills-lock.json`) exits 0, while staging a `.ts` file fails fast with `pnpm install` instructions.
- `diff -u <(sed -n '/^## Linting and Pre-Commit$/,/^## /p' /Users/lesterlee/Developer/project-template/AGENTS.md | sed '$d') <(sed -n '/^## Linting and Pre-Commit$/,/^## /p' AGENTS.md | sed '$d')` — verifies the `Linting and Pre-Commit` section in `AGENTS.md` matches `project-template/AGENTS.md` word for word.

**Validation results:**
- `test -x .githooks/pre-commit && /bin/bash -n .githooks/pre-commit`, `pnpm lint`, and `pnpm compile` passed (Bash 3.2.57, 83 files linted).
- Test seam: real `git commit` in a disposable linked worktree using the local Biome install, with no Git or Biome mocks. The first test failed before the hook existed because Git accepted an invalid staged file. `pnpm test scripts/pre-commit.test.mjs` then passed all six cases: rejection and re-staging, ignoring unstaged changes, no-dependency docs and metadata commit, and fail-fast checks for staged TS, CSS, and JSONC. Fixtures are cleaned up without changing this checkout's Git config.
- `diff -u` of the sections extracted with `awk` found no differences. README documents `pnpm verify` as the merge suite; the review stage runs it in full.
