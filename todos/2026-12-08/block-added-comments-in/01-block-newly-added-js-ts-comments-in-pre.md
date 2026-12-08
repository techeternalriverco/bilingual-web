Status: in_progress
# 01: Block newly added JS/TS comments in pre-commit

**What to build:** Install `oxc-parser` as a root `devDependency` (with `pnpm-lock.yaml` updated), add a self-contained AST-based JS/TS comment checker inside `.githooks/`, and wire it into `.githooks/pre-commit` while preserving Bash 3.2 compatibility and check-only behavior. On commit, every staged JS/TS file (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts`, `.cts`) outside ignored tool and lockfile paths is parsed from the Git index and checked only on newly added lines from the staged diff: newly added single-line, block, and JSDoc comments fail with `file:line` and a concise snippet without mutating the working tree; newly added URL strings, shebang lines, and the Spec's whitelisted linter/compiler directives pass; untouched legacy comments and unstaged working-tree comments pass; non-JS/TS commits do not require `oxc-parser`, while staged JS/TS files fail fast with clear install instructions (such as `pnpm install`) when `oxc-parser` or Node.js is missing.

**Source:** `specs/2026-12-08/block-added-comments-in.md` (reference implementation in `/Users/lesterlee/Developer/project-template/.githooks/pre-commit` and `.githooks/check-js-comments.mjs`)

**Covers:** `#1, #2, #3, #4, #5`

**Blocked by:** None (can start immediately)

- [x] `oxc-parser` is installed in root `package.json` `devDependencies` and `pnpm-lock.yaml` is updated.
- [x] A self-contained JS/TS comment checker in `.githooks/` is wired into `.githooks/pre-commit`, keeping `.githooks/pre-commit` executable, Bash 3.2 compatible, and check-only.
- [x] Staging newly added single-line, block, or JSDoc comments in any applicable JS/TS file (`.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts`, `.cts`) causes `.githooks/pre-commit` to exit non-zero, print `file:line` with the offending comment snippet, and leave the working tree unmodified.
- [x] Staging newly added URL strings (such as `"https://example.com"`), shebang lines, or whitelisted directives (`biome-ignore`, `biome-ignore-all`, `biome-ignore-start`, `biome-ignore-end`, `eslint-disable`, `eslint-enable`, `eslint `, `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck`, `@ts-check`, `@vitest-environment`, `v8 ignore`, `c8 ignore`, `istanbul ignore`, `vite-ignore`, `@vite-ignore`, `@__PURE__`, `#__PURE__`, `@__NO_SIDE_EFFECTS__`, `#__NO_SIDE_EFFECTS__`, triple-slash `<reference ...>`) passes `.githooks/pre-commit`.
- [x] Editing and staging a non-comment line in a file with pre-existing legacy comments passes `.githooks/pre-commit`.
- [x] Having an unstaged disallowed comment in the working tree while the staged index contains no newly added disallowed comments passes `.githooks/pre-commit`.
- [x] Staging a JS/TS file when `oxc-parser` is missing fails fast with a non-zero exit status and install instructions, while non-JS/TS commits (such as `.md`, `.css`, `.json`, `.sh`) are not blocked by the comment check or missing `oxc-parser`.
- [x] Automated tests cover all of the above pre-commit comment scenarios against real Git index and working-tree states, and all newly added files pass Biome linting and formatting.

**Validation:** Run `bash -n .githooks/pre-commit` to verify Bash syntax, `pnpm test` to run the new pre-commit comment tests covering all acceptance criteria, and `pnpm lint` to verify Biome compliance across the new hook script and tests.

**Validation results:**

- `/bin/bash -n .githooks/pre-commit` passed on Bash 3.2.57.
- `pnpm test scripts/pre-commit.test.mjs` passed all 23 integration cases. The tests use real commits in temporary linked worktrees to verify hook diagnostics, staged and unstaged contents, dependency failures, and the existing Biome checks.
- `pnpm lint`, `pnpm compile`, and `git diff --check` passed. The full `pnpm verify` suite is reserved for the Review stage.
