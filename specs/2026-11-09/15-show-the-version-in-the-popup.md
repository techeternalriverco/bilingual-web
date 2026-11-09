Status: ready_for_planning
# Show the version in the popup

Brief: `briefs/2026-11-09/09-show-the-version-in-the-popup.md`

## Problem Statement

Lester installs new builds with "Load unpacked" and tests them on real pages. Nothing in the extension tells him which build Chrome is running, so when a page misbehaves he cannot tell a new build from an old one that was never reloaded, or from a second copy of the extension. He has already chased a bug that was fixed in a build Chrome had not loaded.

## Solution

The popup shows the loaded build's version, for example `v0.2.0`, as quiet secondary text in its footer next to the "Settings" link. It is the version Chrome reports in the manifest, which comes from `package.json`, so it always matches the card at `chrome://extensions`. It shows in every popup state.

## User Stories

1. As a tester, I want the popup to show the extension's version, so that I know which build Chrome is running.
2. As a tester, I want the version prefixed with `v` (for example `v0.2.0`), so that it reads as a version at a glance.
3. As a tester, I want the popup version to equal the version on the extension's card at `chrome://extensions`, so that the two never disagree.
4. As a tester, I want the version taken from the build's manifest, so that a build that was not reloaded shows its old version.
5. As a tester with no API key set, I want to see the version, so that I can check the build before setting a key.
6. As a reader on a translatable page, I want to see the version, so that I can report which build translated it.
7. As a reader on a page the extension cannot reach ("Not available on this page"), I want to see the version, so that every popup state answers "which build?".
8. As a reader, I want the version to stay quiet and secondary, so that the translate button stays the main action.
9. As a reader, I want the rest of the popup layout unchanged, so that nothing I use moves.
10. As a maintainer, I want `docs/behavior.md` to say where the version shows and where it comes from, so that later work keeps them in sync.

## Implementation Decisions

- **Source**: the popup reads `browser.runtime.getManifest().version` inside the `App` component at render, never at module scope (a module-scope read would run at import, before any test stub). WXT already writes `package.json`'s `version` into the generated manifest, so there is no second copy of the version and no build-time constant. `wxt.config.ts` and `package.json` are not changed by this Spec (the release step bumps the version).
- **Build check**: `scripts/check-zip.mjs` also asserts that the built manifest's `version` equals `package.json`'s `version`, so `pnpm check:zip` proves the two agree.
- **Copy**: `utils/messages.ts` gains `popupVersion: (version: string) => \`v${version}\``, following the existing function-valued messages such as `failureHttp`; the popup renders `messages.popupVersion(version)`.
- **Placement**: the popup's last row, which today holds only the "Settings" link, becomes a footer element with class `popup-footer` that holds the link on the left and the version on the right. In `assets/ui.css`, `.popup-footer` is `display: flex; justify-content: space-between; align-items: baseline;` and takes over the `border-top: 1px solid var(--divider)` and `padding-top: var(--space-2)` now on `.popup .settings-link`, so the divider still spans the full popup width. The version renders as `v<version>` in a plain text element (no link, no button), outside the conditional key/no-key blocks, so it shows in every state, including before settings load.
- **Look**: the version element has class `popup-version`: `.popup-version { color: var(--help); font-size: 0.75rem; }` (the popup body is `0.875rem`). `--help` on `--card` is already contrast-checked in both themes; no new colour token. The translate button, the status text, the notice, and the other controls keep their current markup and styles.
- **Accessibility**: the version is ordinary visible text read in document order; no `aria-live`. It does not add a tab stop.
- **Docs**: `docs/behavior.md`, API key gate, right after the line "The popup always shows a "Settings" link to the options page.": the popup always shows the extension's version as `v<version>` next to the "Settings" link; the value is the manifest version, which WXT takes from `package.json`, so it matches `chrome://extensions`.

## Testing Decisions

- Good tests render the popup `App` with React Testing Library against the WXT fake browser, as `entrypoints/popup/App.test.tsx` does, and assert what the user sees.
- Test setup: the WXT fake browser does not implement `runtime.getManifest` (it throws `MockNotImplementedError`), and `vitest.setup.ts` resets the fake browser before and restores mocks after every test. So `vitest.setup.ts`'s `beforeEach` stubs `fakeBrowser.runtime.getManifest` to return a manifest with a fixed `version` (for example `'0.0.0-test'`), keeping every existing `render(<App />)` working; a test that needs a specific version overrides it.
- Version: with the manifest stub returning `9.8.7`, the popup shows `v9.8.7`.
- States: the version shows with no API key, with a key on a translatable page, and with a key when the page is unavailable ("Not available on this page").
- Layout: the version is not inside the translate button, the notice, or the status text, and adds no focusable element (Tab order unchanged).
- Look: `assets/ui.test.js` asserts that the `.popup-version` rule uses `var(--help)` and a `font-size` smaller than `0.875rem` (component tests do not load CSS).
- Contrast: `--help` on `--card` is already covered by the pair list in `assets/ui.test.js`; no change.
- Build: `pnpm check:zip` fails when the built manifest's `version` differs from `package.json`'s.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual check after merge: after loading the built extension, the popup's version matches the extension card at `chrome://extensions`.

## Out of Scope

- The version on the options page, in translated pages, or elsewhere; a changelog view, "what's new" notice, or update prompt; a build number, commit hash, or date; changing how or when the version is bumped (Brief Out of scope).
