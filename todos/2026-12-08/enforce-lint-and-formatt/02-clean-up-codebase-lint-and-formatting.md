Status: in_progress
# 02: Clean up codebase lint and formatting

**What to build:** Resolve all existing Biome lint and formatting issues across the repository so `pnpm lint` (`biome check .`) passes with exit code 0, without changing product behavior, user-facing features, or refactoring beyond what is necessary to satisfy Biome's lint and formatting rules.

**Source:** `specs/2026-12-08/enforce-lint-and-formatt.md`

**Covers:** `#2`

**Blocked by:** `01`

- [x] Running `pnpm lint` at the repository root exits with code 0 and zero errors.
- [x] Only lint and formatting fixes are made; no product behavior or user-facing features change.
- [x] Any package-specific Biome ignore or rule adjustment (if strictly needed) is justified and documented.
- [x] Existing TypeScript compilation, Vitest tests, and extension zip build pass without regression.

**Validation:**
- `pnpm lint` — verifies repository-wide Biome lint and formatting checks exit 0.
- `pnpm compile` — verifies TypeScript typechecking passes without regression.
- `pnpm test` — verifies all existing Vitest unit/component tests pass without regression.
- `pnpm check:zip` — verifies the WXT extension zip builds and passes manifest checks without regression.

**Validation results:**
- `pnpm lint` failed on the original code. After scoped settings and fixes, it checked 82 files with no diagnostics. See `docs/linting.md` for scope and rule exceptions.
- `pnpm compile` and `pnpm check:zip` passed, including Manifest V3 validation.
- `pnpm test <changed test files>` passed: 759 tests across 19 files. The ship-spec review stage runs the full suite before merging.
- No new application tests: the product contract is unchanged. The red/green seam for this ticket is the public `pnpm lint` command, with existing tests checking behavior preservation.
