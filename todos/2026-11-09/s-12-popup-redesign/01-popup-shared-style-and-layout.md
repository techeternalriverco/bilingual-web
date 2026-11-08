Status: completed
# 01: Popup uses the shared light/dark stylesheet with the translate button as its primary action

**What to build:** Opening the popup shows the same look as the redesigned options page, in the system font, following the system light or dark mode, at a fixed compact width. Top to bottom: without a key, the no-key message styled as a notice with its "Open settings" link (and nothing else but the settings link); with a key, the translate/restore button as the full-width primary action, with the "Not available on this page." or "Translation is off for this site." note styled as a notice directly under it; then compact labelled rows for Display mode, Translation style, and the site rule ("This site:" and the hostname); then the "Settings" link at the bottom. Every control keeps its accessible name and shows the shared focus ring. What each control saves, the toggle, injection, and the site-rule semantics are unchanged.

Follow the Spec's **Stylesheet**, **Layout**, **Controls**, **Text**, and **Behaviour unchanged** decisions: the popup entry point imports the shared stylesheet from Spec 11 (and is the only popup-side importer); the popup's `<main>` has the class `popup`, and all popup layout rules (`width: 320px`, compact spacing) live under `.popup` in that same stylesheet. Add one notice style (notice text on notice background tokens, defined for light and dark) used by all three notices. The selects stay selects; there is no switch in the popup. Reuse the shared button, select, and focus styles rather than adding popup-specific copies. No new dependency.

**Docs:** existing strings stay. If any popup string is reworded in the messages module, update every `docs/behavior.md` line that quotes it in the same commit.

**Source:** `specs/2026-11-08/12-popup-redesign.md` (User Stories 1, 2, 3, 5, 6, 7, 8, 9, 10, 11; Implementation Decisions: Stylesheet, Layout, Controls, Text, Behaviour unchanged; Testing Decisions: Primary action, Every existing control and message, Contrast and focus). Depends on Spec 11's `assets/ui.css` and its tests. Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md` (Acceptance 3, 4, 5, 6).

**Blocked by:** None (can start immediately).

- [x] With a key set and a page that answers, the translate/restore button is the first interactive element in the popup, still reads "Translate page"/"Show original", and sends the same `togglePage` toggle.
- [x] Every existing control and message is present in its state: the no-key notice with its "Open settings" link; the not-available notice with the button disabled; the never-site notice with the button disabled; the Display mode, Translation style, and "This site:" selects; the "Settings" link last.
- [x] The popup's root `<main>` has the class `popup`, the popup entry point imports the shared stylesheet, and the stylesheet's `.popup` rules set `width: 320px`.
- [x] The three notices render with the shared notice style (a common class), and the contrast test in the shared stylesheet tests checks notice text on notice background at least 4.5:1 in both light and dark mode.
- [x] The shared focus and scheme test still passes for the popup's controls (button, select, link); no popup-only focus rule is added.
- [x] Existing popup tests change only for changed text or structure; every setting saves the same values as before.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test entrypoints/popup` — primary-action order, every control and message per state, and the existing behaviour tests pass.
- `pnpm test assets/ui.test.js` — the notice pair meets 4.5:1 in light and dark mode, and the focus/scheme test passes.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages; the popup's CSS is in the ZIP and no content-script CSS is emitted.
- `grep -q "assets/ui.css\|@/assets/ui.css" entrypoints/popup/main.tsx` — the popup imports the shared stylesheet.
- Manual (after merge, record as untested if not run): in real Chrome, the popup in light and dark mode looks polished and matches the options page; Tab through every control and see the focus ring.

## Validation results

- TDD seams agreed in the Spec: rendered popup controls/keyboard order and the shared stylesheet contract/contrast. Each layout/notice slice was run red before implementation and green afterward.
- `pnpm compile`: passed.
- `pnpm test entrypoints/popup`: 20 tests passed.
- `pnpm test assets/ui.test.js`: 4 tests passed, including notice contrast in both schemes and shared focus coverage.
- `pnpm test`: 374 tests passed across 20 files.
- `pnpm check:zip`: passed. Additional ZIP inspection confirmed popup.html references the packaged shared CSS and no content-script CSS is emitted.
- `grep -q "assets/ui.css\|@/assets/ui.css" entrypoints/popup/main.tsx`: passed.
- UI strings and settings semantics remain unchanged; `docs/behavior.md` requires no text update.
- Manual real-Chrome light/dark visuals and rendered focus are untested, tracked in backlog `2026-11-09-s-12-popup-redesign-01`.
- Automated final validation performed by internal validator; review follows after both Tickets.

### Review round 1 correction

- Kept a disabled primary "Translate page" button in the top slot while active-tab status loads. Once the status resolves, the real page action replaces it without inserting a new slot above the selects.
- Added a deferred browser-status regression test; observed it fail before the correction and pass afterward. It checks the pending disabled button, final enabled action, and preservation of the same select nodes/order. Existing toggle tests now wait for page readiness before clicking.
- Reran every Ticket validation command: `pnpm compile` passed; `pnpm test entrypoints/popup` passed (27 tests); `pnpm test assets/ui.test.js` passed (4 tests); `pnpm test` passed (381 tests across 20 files); `pnpm check:zip` passed; stylesheet-import grep passed; `git diff --check` passed.
- No new UI strings or setting semantics. Manual Chrome checks remain in the existing backlog record. Review baseline follow-ups are recorded as `2026-11-09-s-12-popup-redesign-02` through `-04`, without unrelated code cleanup.
