Status: completed
# 02: The zip check proves the built manifest version equals package.json

**What to build:** `pnpm check:zip` also fails when the built extension's manifest `version` differs from the `version` in `package.json`, naming both values in the failure, and passes when they agree. This proves the version the popup shows (the manifest version) is the project's version file, so the popup and `chrome://extensions` can never disagree with `package.json`. Follow the Spec's **Build check** decision: the assertion lives in the existing zip check script beside its other manifest checks. No change to `wxt.config.ts` or `package.json`.

**Source:** `specs/2026-11-09/15-show-the-version-in-the-popup.md` (User Stories 3, 4; Implementation Decisions: Build check; Testing Decisions: Build). Brief: `briefs/2026-11-09/09-show-the-version-in-the-popup.md` (Acceptance 1, 5).

**Blocked by:** None (can start immediately).

- [x] `pnpm check:zip` passes on the current tree (manifest version equals `package.json` version).
- [x] With the zip built and `package.json`'s version then changed, the check script exits non-zero and its message names the manifest version and the `package.json` version.

**Validation:** This script has no unit-test seam (it inspects the real built zip); verify it end to end:
- `pnpm check:zip` — exits 0.
- `pnpm check:zip && npm pkg set version=9.9.9 && (node scripts/check-zip.mjs; echo "exit=$?"); git checkout -- package.json` — prints the version mismatch and `exit=1`; `package.json` is restored afterwards (`git diff --quiet package.json` exits 0).
- `pnpm compile` and `pnpm test` — repository-wide checks pass.

**Validation results:**
- No unit-test seam: the existing script inspects the real built ZIP via `unzip`, so validation exercised that process boundary end to end, as planned.
- Before implementation, changing `package.json` to `9.9.9` after building a `0.1.0` ZIP incorrectly passed (exit 0), establishing the missing guard.
- `pnpm check:zip` — passed with manifest and package versions both `0.1.0`.
- With the built ZIP unchanged and `package.json` temporarily set to `9.9.9`, `node scripts/check-zip.mjs` exited 1 and printed `manifest version "0.1.0" does not match package.json version "9.9.9"`.
- Temporary package edits were restored with an EXIT trap; `git diff --quiet -- package.json` passed afterward. No version bump or WXT configuration change is included.
- `pnpm compile` — passed.
- `pnpm test` — passed, 21 files / 417 tests.
