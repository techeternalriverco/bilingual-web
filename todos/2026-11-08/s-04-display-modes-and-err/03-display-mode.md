Status: completed
# 03: Bilingual or translation-only mode, chosen in the popup and applied live

**What to build:** The popup gains a display mode control (Bilingual / Translation only), shown while a key is set. The choice is saved to settings as `displayMode` (`bilingual` | `translationOnly`, default `bilingual`) and is the default for the next page. The content script watches settings and applies a change to the current page at once, with no new request.

Rendering follows the Spec: the mode is an extension-owned attribute on the document root plus a small injected stylesheet scoped to extension-owned selectors. In translation-only mode, each paragraph that has a translation carries an extension-owned `data-` attribute and the stylesheet hides its original child nodes, not the paragraph itself, so its appended translation stays visible. Bare text nodes of such paragraphs are wrapped in an extension-owned inline span only while in translation-only mode, and unwrapped when switching back to bilingual or on restore. Paragraphs that become translated later in translation-only mode are handled the same way. Restore brings the originals back in either mode and removes the root attribute, the paragraph attributes (never leaving `class=""` or an empty attribute), every wrapper, the stylesheet, and the translations, so `body.innerHTML` is byte-for-byte unchanged. The extension's own wrappers and attribute changes are never collected as new paragraphs.

Assumption (not stated in the Spec): only a paragraph whose translation is shown has its original hidden. A paragraph still waiting for its translation, skipped as already in the target language, or showing an inline error keeps its original visible, so no text disappears without a replacement.

**Source:** `specs/2026-11-08/04-display-modes-and-errors.md` (User Stories 1, 2, 7, 8, 9; Implementation Decisions: settings, popup, Rendering; Testing Decisions: Display, Popup, restore byte-for-byte, `docs/behavior.md`). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Scope: Display, Popup contents; Acceptance 8).

**Blocked by:** None (can start immediately).

- [x] Settings read `displayMode` as `bilingual` when never saved; the popup's mode control shows the saved value and writes changes to settings.
- [x] In translation-only mode, translated paragraphs' original nodes are hidden (including bare text, through the wrapper) and their translations visible; untranslated, skipped, and errored paragraphs keep their originals visible.
- [x] Switching translation-only → bilingual on a translated page shows originals and translations again, removes every wrapper, and sends no request; a paragraph translated after switching to translation-only is hidden too.
- [x] Restore from translation-only leaves `body.innerHTML` (and the root element's attributes) byte-for-byte as before translating, including on paragraphs whose original markup had no `class` or `data-` attributes.
- [x] A mode change while the page shows the original only saves the setting; the page is unchanged.
- [x] Wrapping and attribute changes do not make the `MutationObserver` collect new paragraphs or re-send text.
- [x] `docs/behavior.md` gains `displayMode` in the settings table and a Display modes section (what is hidden, live switching without retranslating, restore in either mode).

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — settings default test, popup test (mode control writes `displayMode`), Page translator tests (translation-only hides originals and keeps translations visible, switching back shows both and unwraps, live change sends no request, restore byte-for-byte from translation-only) pass, plus all existing tests.
- `grep -q 'displayMode' docs/behavior.md && grep -qi 'translation-only' docs/behavior.md` — behavior doc records the modes.
- Manual (after merge, recorded as untested if not run): on a live page, switch between both modes from the popup while translated, then restore.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 183 passed, including the settings default test, popup mode-control tests, and Page translator display-mode tests (translation-only hides translated originals and keeps translations and nested blocks visible; pending, skipped, and errored originals stay visible; live switching both ways unwraps and sends no request; later translations follow the mode; restore byte-for-byte with root attributes; mode change while original only saves; wrappers not collected).
- `grep` behavior doc check — passed.
- Manual live-page check — not run (no browser in this session); recorded as untested.
