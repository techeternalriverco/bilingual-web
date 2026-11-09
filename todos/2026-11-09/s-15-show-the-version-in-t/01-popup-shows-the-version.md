Status: completed
# 01: The popup shows the loaded build's version in every state

**What to build:** Opening the popup shows the version of the build Chrome has loaded as `v<version>` (for example `v0.2.0`), as quiet secondary text on the right of the popup's last row, with the "Settings" link on the left. The value is the manifest version Chrome reports, which WXT takes from `package.json`, so it matches the extension's card at `chrome://extensions`. It shows in every popup state: no API key, a key on a translatable page, a key on a page that is "Not available on this page", and before settings load. Nothing else in the popup moves or changes look.

Follow the Spec's Implementation Decisions exactly:

- **Source**: read the manifest version inside the popup `App` at render, never at module scope. No build-time constant, no change to `wxt.config.ts` or `package.json`.
- **Copy**: a function-valued `popupVersion` message (`v${version}`), following the existing function-valued messages such as `failureHttp`.
- **Placement**: the last row becomes a footer element with class `popup-footer` (flex, `justify-content: space-between`, `align-items: baseline`) that takes over the divider border and top padding now on `.popup .settings-link`, so the divider still spans the popup width. The version is a plain text element (no link, no button, no tab stop, no `aria-live`), outside the conditional key/no-key blocks.
- **Look**: class `popup-version` with `color: var(--help)` and `font-size: 0.75rem`; no new colour token. The translate button, status text, notice, and other controls keep their markup and styles.
- **Test setup**: the WXT fake browser does not implement `runtime.getManifest`, so the shared test setup's `beforeEach` stubs it to return a manifest with a fixed version (for example `'0.0.0-test'`), keeping every existing popup render working; a test needing a specific version overrides it.
- **Docs**: in `docs/behavior.md`, API key gate, right after "The popup always shows a "Settings" link to the options page.", add that the popup always shows the extension's version as `v<version>` next to the "Settings" link, and that the value is the manifest version, which WXT takes from `package.json`, so it matches `chrome://extensions`.

**Source:** `specs/2026-11-09/15-show-the-version-in-the-popup.md` (User Stories 1–10; Implementation Decisions: Source, Copy, Placement, Look, Accessibility, Docs; Testing Decisions: all except Build). Brief: `briefs/2026-11-09/09-show-the-version-in-the-popup.md` (Acceptance 1–5).

**Blocked by:** None (can start immediately).

- [x] With the manifest stub returning `9.8.7`, the popup shows `v9.8.7`.
- [x] The version shows with no API key, with a key on a translatable page, and with a key when the page is unavailable ("Not available on this page").
- [x] The version is not inside the translate button, the notice, or the status text, and the popup's focusable elements and Tab order are unchanged.
- [x] The "Settings" link and the version share one footer row; the divider above it spans the full popup width.
- [x] `assets/ui.test.js` asserts the `.popup-version` rule uses `var(--help)` and a `font-size` smaller than `0.875rem`.
- [x] Every existing popup test still passes without per-test manifest setup.
- [x] `docs/behavior.md` states that the popup shows the version and that it comes from `package.json` through the manifest.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test entrypoints/popup/App.test.tsx assets/ui.test.js` — version, per-state, layout/Tab-order, and CSS rule tests pass (React Testing Library on the WXT fake browser with a stubbed `runtime.getManifest`).
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- `grep -n "package.json" docs/behavior.md` — the version line is present under API key gate.
- Manual (after merge, recorded as untested if not done): load the built extension; the popup's version matches its card at `chrome://extensions`.

**Validation results:**
- Pre-agreed seams: popup rendering and keyboard behavior through React Testing Library with the WXT fake browser, plus source CSS assertions, as specified in the Spec. Manifest and storage stubs stay at browser API boundaries.
- TDD red: the manifest-version rendering test failed because `v9.8.7` was absent; minimal footer and message implementation made it pass. The CSS footer test then failed because `.popup-footer` was absent; moving the divider and adding the secondary version style made it pass.
- `pnpm compile` — passed.
- `pnpm test entrypoints/popup/App.test.tsx assets/ui.test.js` — passed, 34 tests, including settings still loading and Tab order in all three loaded states.
- `pnpm test` — passed, 21 files / 417 tests.
- `pnpm check:zip` — passed; built and packaged `bilingual-web-0.1.0-chrome.zip`.
- `grep -n "package.json" docs/behavior.md` — passed; version-source rule present under API key gate.
- Real Chrome loading, visual layout, and comparison with `chrome://extensions` remain untested; recorded as `2026-11-09-s-15-show-the-version-in-t-01` in `backlog/backlog.jsonl`.
