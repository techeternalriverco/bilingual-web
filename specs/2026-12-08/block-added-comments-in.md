Status: ready_for_planning
# Block Added Comments in Pre-Commit

Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Block added comments in pre-commit.md`

## Problem Statement

Coding agents and contributors can commit newly added explanatory comments and JSDoc blocks in JavaScript and TypeScript source files, cluttering the codebase and adding maintenance noise. Prompt-level instructions alone do not reliably prevent this, and the current pre-commit hook only checks Biome linting and formatting.

## Solution

Add a self-contained, AST-based comment check for staged JavaScript and TypeScript source files inside the repository's `.githooks/` directory, wire it into `.githooks/pre-commit`, install `oxc-parser` as a root `devDependency`, and document the no-added-comments policy in `AGENTS.md`. The check inspects only newly added lines from the Git index so pre-existing comments and unstaged working-tree edits do not block commits, while rejecting newly added disallowed comments with `file:line` and a snippet.

## User Stories

1. As a contributor or agent committing staged JavaScript or TypeScript changes, I want newly added single-line, block, or JSDoc comments to fail the pre-commit check with `file:line` and a comment snippet without modifying my working tree, so that disallowed commentary cannot enter the codebase.
2. As a contributor or agent committing staged JavaScript or TypeScript changes, I want newly added URL strings (such as `"https://example.com"`), shebang lines, and whitelisted linter/compiler directives to pass the pre-commit check, so that valid code and tooling directives are never blocked.
3. As a contributor or agent editing a file that already contains legacy comments, I want staging changes to non-comment lines to pass the pre-commit check, so that I am not forced to clean up untouched legacy comments to commit unrelated work.
4. As a contributor or agent with an unstaged disallowed comment in my working tree, I want committing staged changes that contain no newly added disallowed comments to pass the pre-commit check, so that the hook validates only what is actually being committed.
5. As a contributor or agent working in a checkout where `oxc-parser` is not installed, I want committing staged JavaScript or TypeScript files to fail fast with clear install instructions while non-code commits continue to succeed, so that comment enforcement is never silently skipped and non-code commits are never blocked.
6. As a contributor or agent reading the repository instructions, I want `AGENTS.md` to state that newly added comments in JS/TS and Go code are disallowed and enforced by `.githooks/pre-commit`, so that the commit policy is clear before writing code.

## Implementation Decisions

- The repository contains a single root pnpm-managed JavaScript/TypeScript package and no Go modules; only the JS/TS comment check is added.
- `oxc-parser` is installed as a `devDependency` of the root package (with the lockfile updated).
- A self-contained JS/TS comment checker lives inside `.githooks/` and is wired into `.githooks/pre-commit`, keeping `.githooks/pre-commit` Bash 3.2 compatible and check-only (never mutating the working tree).
- The comment check applies uniformly to all committers (agents and humans) and runs only on staged JS/TS files matching `.ts`, `.tsx`, `.js`, `.jsx`, `.mjs`, `.cjs`, `.mts`, or `.cts` outside ignored tool and lockfile paths. Non-JS/TS files (such as `.css`, `.json`, `.jsonc`, `.sh`, `.md`, config files) are not checked for comments, and commits with no staged JS/TS files do not require `oxc-parser`.
- When staged JS/TS files are present and `oxc-parser` (or Node.js) is missing, the hook fails fast with a non-zero exit status and clear install instructions (such as `pnpm install`).
- The check is strictly **diff-only** and **index-only**: it determines newly added line numbers from the staged diff and parses the staged blob from the Git index, ignoring unstaged working-tree edits and leaving untouched pre-existing comments alone. Any disallowed comment that overlaps at least one newly added line is rejected.
- Only shebang lines and the following JS/TS linter/compiler directives are allowed: `biome-ignore` (including `-all`, `-start`, `-end`), `eslint-disable`, `eslint-enable` (including `-next-line`, `-line`), `eslint ` directives, `@ts-expect-error`, `@ts-ignore`, `@ts-nocheck`, `@ts-check`, `@vitest-environment`, `v8 ignore`, `c8 ignore`, `istanbul ignore`, `vite-ignore`, `@vite-ignore`, `@__PURE__`, `#__PURE__`, `@__NO_SIDE_EFFECTS__`, `#__NO_SIDE_EFFECTS__`, and triple-slash `<reference ...>` directives.
- All other newly added comments (single-line, block, and JSDoc) are rejected with a non-zero exit status, reporting each violation as `file:line` with a concise snippet of the offending comment.
- Because `oxc-parser` parses the JS/TS AST, comment-like sequences inside string literals (such as URLs like `"https://example.com"`) are not treated as comments.
- `AGENTS.md` under `Linting and Pre-Commit` is updated to document that `.githooks/pre-commit` checks lint, formatting, and disallowed comments on staged code files, and that newly added comments in JS/TS and Go code are disallowed (only shebangs and linter/compiler directives are allowed), matching the shared project template policy.
- Existing Biome, TypeScript, test, and zip verification checks remain green with no changes to Biome rules.

## Testing Decisions

- Good tests verify the observable behavior of `.githooks/pre-commit` against real Git index and working-tree states rather than internal helper implementation details:
  - Staging newly added single-line, block, and JSDoc comments in JS/TS files causes the hook to exit non-zero and output `file:line` with the offending comment snippet, without mutating the working tree.
  - Staging newly added URL strings (such as `"https://example.com"`), shebang lines, and whitelisted directives (such as `// biome-ignore`, `// @ts-expect-error`, `// @vitest-environment`, `/* @__PURE__ */`, `/// <reference types="..." />`) passes the hook.
  - Editing and staging a non-comment line in a file with pre-existing legacy comments passes the hook.
  - Having an unstaged disallowed comment in the working tree while the staged index has no newly added disallowed comments passes the hook.
  - Staging a JS/TS file when `oxc-parser` is unavailable fails fast with an install hint, while non-code commits still pass.
  - Repository verification (`pnpm verify`) passes without regression, and `AGENTS.md` documents the no-added-comments rule.
- Prior art: existing repository verification (`pnpm verify`: `pnpm lint`, `pnpm compile`, `pnpm test`, `pnpm check:zip`) and Git pre-commit hook verification with `core.hooksPath` from the previous linting spec.
- Manual checks after merge: none.

## Out of Scope

- Adding a Go comment checker or registering Go modules (this repository has no Go code).
- Automatically stripping or rewriting comments during pre-commit (check-only; reject the commit instead).
- Removing pre-existing comments in untouched lines or files.
- Checking shell scripts (`.sh`), Python files, config files (`.json`, `.jsonc`, `.yaml`, `.toml`), stylesheets (`.css`), or documentation (`.md`).
- Adding agent post-edit hooks or CI workflow checks.
- Changing existing Biome rules or `docs/linting.md` / `README.md`.
