Status: completed
# 05: Popup translate/restore button that shows the page's state

**What to build:** With a key saved, the popup shows a button that sends the same toggle as `Alt+A` to the active tab. On open it asks the active tab's content script for its state and labels itself "Translate page" when the page shows the original, or "Show original" when it is translated; after a click the label follows the new state. When no content script answers (`chrome://` pages, the Web Store, tabs opened before the extension loaded), the button is disabled and the popup shows "Not available on this page." With no key, the existing no-key prompt stays and no translate button is rendered.

**Source:** `specs/2026-11-08/02-page-translation-toggle.md` (User Stories 3, 5, 7, 15; Implementation Decisions: Triggers (popup part), new strings in the messages module, `docs/behavior.md`). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 2, 4).

**Blocked by:** 01 (Alt+A translates the page's paragraphs and restores the original).

- [x] "Translate page", "Show original", and "Not available on this page." live in the messages module with that exact copy.
- [x] React Testing Library with the fake browser: when the content script reports the original state, the button reads "Translate page"; when it reports translated, "Show original".
- [x] Clicking the button sends the toggle to the active tab, and the label changes to match the returned state.
- [x] When the tab message fails (no content script), the button is disabled and "Not available on this page." is shown.
- [x] With no key saved, the no-key prompt and "Open settings" link show and no translate button is rendered (existing tests still pass).
- [x] `docs/behavior.md` records the popup button, its two labels, and the unavailable-page behavior.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — popup label-by-state, click-toggles, unavailable-page, and no-key tests pass, plus all existing tests.
- `grep -q 'Not available on this page.' utils/messages.ts docs/behavior.md` — copy is in the messages module and the behavior doc.
- Manual (after merge, recorded as untested if not run): open the popup on a live article, click "Translate page", confirm translations appear and the label becomes "Show original"; open it on `chrome://extensions` and confirm the disabled button and note.

## Validation results (2026-11-08)

- `pnpm compile` — pass.
- `pnpm test` — pass: 11 files, 127 tests (label by state for original and translated, click sends `togglePage` to the active tab and the label follows twice, unavailable page disables the button with the note, existing no-key tests unchanged).
- `grep -q 'Not available on this page.' utils/messages.ts docs/behavior.md` — pass; each file checked separately (`grep -c` → 1 and 1), since `grep -q` over two files passes when either matches.
- Manual popup check on a live article and on `chrome://extensions` — not run (no Chrome available to the agent); recorded in the backlog as untested.
