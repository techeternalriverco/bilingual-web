# Show the version in the popup: report

Brief: `briefs/2026-11-09/09-show-the-version-in-the-popup.md`
Base: `43885ee07a35c9ecff83448551c35ec6550b3c81`
Head: `1bc1746`
Outcome: done
Version: 0.2.0


## Specs

1. specs/2026-11-09/15-show-the-version-in-the-popup.md — merged 1cced7c; 0 fix rounds; baseline smells: duplicated test assertions, unused settings-link class, unscoped footer CSS (backlogged); untested: Chrome card check (backlog -01), check-zip mismatch test (backlogged)

## Decisions

- One Spec (estimated 1–2 Tickets): a single user-facing outcome.
- Version read with `browser.runtime.getManifest().version` in the popup; WXT writes package.json's version into the manifest, so no second source (Brief Scope: same as chrome://extensions).
- Placement: in the popup footer row beside the "Settings" link, right-aligned, in the existing `--help` colour at a smaller size; shown whether or not settings have loaded (Brief Scope: every state, quiet secondary text).

- Lint fixes 1–7 applied: getManifest default stub in vitest.setup.ts and in-component read; docs line under API key gate; messages.popupVersion; .popup-footer/.popup-version classes and CSS values; ui.test.js CSS assertion; contrast already covered.
- Lint decide 8: add manifest-version == package.json check to scripts/check-zip.mjs (Acceptance 1 needs the build version to equal package.json; a stub-only test proves nothing about the build).

- Release bump minor to 0.2.0: the Brief adds behaviour the user can see (version in the popup).

## Acceptance

1. pass: App.tsx renders messages.popupVersion(getManifest().version); test with manifest 9.8.7 shows v9.8.7; wxt.config sets no version so WXT uses package.json; check-zip.mjs fails on mismatch.
2. pass: footer outside state conditionals; tests cover no key, translatable page, Not available, and before settings load.
3. pass: .popup-version uses var(--help) at 0.75rem; plain text, not focusable; only layout change is the footer row (ui.test.js covers it).
4. pass: docs/behavior.md line 61 states the popup version and its package.json → manifest source.
5. pass: pnpm compile exit 0; pnpm test 21 files / 417 tests; pnpm check:zip passes.
6. manual: build and Load unpacked; in each popup state the footer shows v0.2.0 matching the card at chrome://extensions, looks secondary, divider spans full width (backlog 2026-11-09-s-15-show-the-version-in-t-01).
