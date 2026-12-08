Status: ready_for_planning
# Enforce Lint and Formatting with Pre-Commit Hook

Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Enforce Lint and Formatting with Pre-Commit Hook.md`

## Problem Statement

The repository has no linting or formatting enforcement at commit time or in its verification suite. Lint errors and inconsistent formatting can land unchecked, and contributors and agents lack a repository-standard way to check or auto-fix style and lint issues before committing.

## Solution

Adopt Biome as the single linter and formatter for the repository's root JavaScript/TypeScript package (using the shared project-template baseline), clean up all existing lint and formatting issues across the codebase without changing product behavior, add a Git-native `.githooks/pre-commit` hook that checks staged code files without modifying the working tree or blocking non-code commits in fresh worktrees, and document the policy in `AGENTS.md` and the repository's development documentation.

## User Stories

1. As a contributor or agent, I want to run `pnpm lint` and `pnpm lint:fix` at the repository root, so that I can verify and auto-fix lint and formatting across the entire codebase with a single tool.
2. As a contributor or agent, I want the existing codebase to pass repository-wide lint and formatting checks cleanly without any regression in product behavior, tests, typechecks, or builds, so that the baseline starts green.
3. As a contributor or agent committing with `core.hooksPath` set to `.githooks`, I want commits containing staged code files with lint or formatting violations to fail with a clear diagnostic and fix command without modifying my working tree, and to succeed once fixed and re-staged, so that unchecked issues cannot land.
4. As a contributor or agent working in a clean worktree without installed dependencies, I want commits touching only non-code files (such as Markdown, specs, todos, docs, agent/skill metadata, or `skills-lock.json`) to succeed, while commits staging JavaScript/TypeScript/CSS/JSON code files fail fast with clear install instructions (`pnpm install`), so that documentation and skill commits are never blocked and code checks are never silently skipped.
5. As an agent or contributor reading the repository instructions, I want `AGENTS.md` to contain the verbatim `Linting and Pre-Commit` policy from the shared project template and `README.md` to list the lint scripts alongside the existing verification commands, so that the pre-commit and pre-merge expectations are clear.

## Implementation Decisions

- The repository contains a single pnpm-managed JavaScript/TypeScript package at the repository root and no Go modules.
- `@biomejs/biome` is installed as a single `devDependency` in the root package manifest (with the lockfile updated accordingly). No other linter, formatter, or hook manager is introduced.
- A root `biome.json` is adopted aligned with `/Users/lesterlee/Developer/project-template/docs/lint-baselines/biome.json`: both formatter and linter (`recommended` rules) enabled, 2-space indent, 100-column line width, single quotes and semicolons for JavaScript, Tailwind directives enabled in CSS parser, and the shared exclusions for tool directories, build/test outputs, and lockfiles. Any package-specific ignore or rule adjustment is allowed only when justified and documented in the repository.
- The root package exposes `lint` (running `biome check .`) and `lint:fix` (running `biome check --write .`) scripts.
- All existing lint and formatting issues across the repository's codebase are resolved so `pnpm lint` exits 0, without changing product behavior, user-facing features, or refactoring beyond what is required to satisfy the lint and formatting rules.
- An executable `.githooks/pre-commit` script is added based on `/Users/lesterlee/Developer/project-template/.githooks/pre-commit`, remaining Bash 3.2 compatible (`bash -n .githooks/pre-commit` passes) and registering the root package with `check_biome_package . "pnpm install"`:
  - Staged-files-aware: inspects only staged code files (`*.ts`, `*.tsx`, `*.js`, `*.jsx`, `*.mjs`, `*.cjs`, `*.mts`, `*.cts`, `*.css`, `*.json`, `*.jsonc`) outside ignored tool and lockfile paths (`.agents/*`, `.claude/*`, `.pipeline/*`, `.logs/*`, `.git/*`, `skills-lock.json`, `package-lock.json`, `pnpm-lock.yaml`). Commits touching only non-code files exit 0 even when `node_modules` is absent.
  - Check-only: never modifies working tree files during commit; prints clear diagnostics and the fix command when checks fail.
  - Fail-fast: when staged code files exist for the root package and `node_modules/.bin/biome` is missing or not executable, exits non-zero with clear instructions to run `pnpm install` rather than skipping the check.
- `AGENTS.md` includes the `Linting and Pre-Commit` section copied word for word from `/Users/lesterlee/Developer/project-template/AGENTS.md`.
- `README.md` documents `pnpm lint` and `pnpm lint:fix` in its Develop section alongside `pnpm compile`, `pnpm test`, and `pnpm check:zip`, and the repository's full verification suite before merging includes `pnpm lint` in addition to `pnpm compile`, `pnpm test`, and `pnpm check:zip`.

## Testing Decisions

- Verify external behavior rather than hook or Biome internals:
  - Repository-wide `pnpm lint` exits 0, and `pnpm compile`, `pnpm test`, and `pnpm check:zip` pass without regression.
  - `.githooks/pre-commit` is executable and passes `bash -n .githooks/pre-commit`.
  - In a git checkout with `git config --local core.hooksPath .githooks`, staging a code file with an intentional lint or formatting violation causes `git commit` to fail with a clear error message and leaves the working tree unmodified; fixing the violation and re-staging allows `git commit` to succeed.
  - In a clean worktree without `node_modules`, committing a Markdown-only change (or `skills-lock.json`) succeeds with exit 0, while staging a JavaScript/TypeScript source file fails fast with a clear message instructing to run `pnpm install`.
  - `AGENTS.md` contains the `Linting and Pre-Commit` section from `project-template/AGENTS.md` verbatim.
- Prior art: existing repository verification scripts (`pnpm compile`, `pnpm test`, `pnpm check:zip`) and standard git worktree verification commands.
- Manual checks after merge: none (configuring `core.hooksPath` in other local checkouts is handled outside this repository's scope).

## Out of Scope

- Changing product behavior, user-facing features, or refactoring code beyond what is necessary to resolve lint and formatting issues.
- Introducing other linters, formatters, or hook managers (`golangci-lint`, ESLint, Prettier, Oxlint, husky, lefthook, or Python `pre-commit`).
- Registering Go modules (this repository has none).
- Changing GitHub Actions workflows, Cloudflare configuration, or deployment pipelines.
- Configuring `core.hooksPath` in other checkouts outside the repository.
