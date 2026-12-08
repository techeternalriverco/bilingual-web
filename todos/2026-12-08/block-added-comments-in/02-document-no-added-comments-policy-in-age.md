Status: in_progress
# 02: Document no-added-comments policy in AGENTS.md

**What to build:** Update the `Linting and Pre-Commit` section in `AGENTS.md` to document that `.githooks/pre-commit` checks lint, formatting, and disallowed comments on staged code files, and that newly added comments in JS/TS and Go code are disallowed (only shebangs and linter/compiler directives are allowed), matching `/Users/lesterlee/Developer/project-template/AGENTS.md`.

**Source:** `specs/2026-12-08/block-added-comments-in.md`

**Covers:** `#6`

**Blocked by:** 01

- [x] `AGENTS.md` under `Linting and Pre-Commit` states that `.githooks/pre-commit` checks lint, formatting, and disallowed comments on staged code files and that newly added comments in JS/TS and Go code are disallowed (only shebangs and linter/compiler directives are allowed).
- [x] Existing lint and typecheck checks pass cleanly.

**Validation:** Run `grep -n "disallowed comments" AGENTS.md` to confirm the updated policy is present, and run `pnpm lint && pnpm compile` to verify repository lint and typecheck remain green.

**Validation results:** The policy was found on line 15 of `AGENTS.md`. `pnpm lint` and `pnpm compile` passed. This is a documentation-only change; there is no new runtime behavior to exercise through a test seam.
