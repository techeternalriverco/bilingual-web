Status: in_progress
# 01: Configure Biome and lint scripts

**What to build:** Install `@biomejs/biome` as a single `devDependency` in the root package, add a root `biome.json` aligned with `/Users/lesterlee/Developer/project-template/docs/lint-baselines/biome.json`, and expose `lint` (`biome check .`) and `lint:fix` (`biome check --write .`) scripts in `package.json` so contributors and agents can run Biome checks and auto-fixes from the repository root.

**Source:** `specs/2026-12-08/enforce-lint-and-formatt.md`

**Covers:** `#1`

**Blocked by:** None (can start immediately)

- [x] `@biomejs/biome` is installed as a `devDependency` in `package.json` and `pnpm-lock.yaml` is updated; no other linter, formatter, or hook manager is added.
- [x] Root `biome.json` matches `/Users/lesterlee/Developer/project-template/docs/lint-baselines/biome.json` (formatter and recommended linter enabled, 2-space indent, 100-column line width, single quotes, semicolons, Tailwind directives enabled in CSS parser, shared exclusions; any package-specific ignore or rule adjustment is justified and documented).
- [x] `package.json` defines `"lint": "biome check ."` and `"lint:fix": "biome check --write ."`.
- [x] `biome.json` itself passes Biome validation and `pnpm compile` succeeds.

**Validation:**
- `pnpm exec biome --version` — confirms `@biomejs/biome` is installed and executable from `node_modules/.bin/biome`.
- `pnpm exec biome check biome.json` — confirms the Biome configuration itself parses and passes cleanly.
- `pnpm compile` — confirms no TypeScript regressions from dependency updates.

**Validation results:**
- Before installation, `pnpm exec biome --version` failed because Biome was not installed. After installation it reported `2.6.10`.
- `pnpm exec biome check biome.json` passed (exit 0). Biome emits an informational deprecation notice for the shared baseline's `recommended` key; the baseline was copied verbatim.
- `pnpm compile` passed. No application behavior changed; the executable and configuration checks exercise the tooling directly.
