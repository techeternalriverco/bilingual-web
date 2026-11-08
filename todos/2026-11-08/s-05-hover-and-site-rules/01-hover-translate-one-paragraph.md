Status: completed
# 01: Hold the modifier over a paragraph to translate just that paragraph

**What to build:** With hover translation on, holding the chosen modifier key while the pointer is over an untranslated paragraph translates only that paragraph. Settings gain `hoverEnabled` (boolean, default `true`) and `hoverModifier` (`shift` | `alt` | `ctrl`, default `shift`). The content script tracks the element under the pointer and reacts to `keydown` of the chosen modifier, and to `mousemove` with that modifier held. It resolves the nearest paragraph by the same collection rules as page translation (tag list, own text, exclusions; extension-owned nodes never count). If that paragraph is untranslated and not excluded, it goes through the same path as page translation: key gate (no key → nothing sent), target-language skip, the debounced batcher, the cache, rendering in the current display mode and style, and inline errors with Retry. Only the modifier currently in settings counts, and the content script follows settings changes live (switching to Alt makes Shift stop and Alt start; turning hover off stops it).

Hover translations do not change the page's translated/original state (`getState` still reports `original`). Toggling from original translates the rest of the page and never re-sends a paragraph hover already translated. Restore removes every inserted translation and error, hover ones included, together with the display attributes and stylesheet, so `body.innerHTML` and the root element's attributes are byte-for-byte as before. While the page shows the original but holds hover translations, a mode or style change still applies to them live. A hover result that arrives after a restore inserts nothing.

**Source:** `specs/2026-11-08/05-hover-and-site-rules.md` (User Stories 1, 2, 3, 5, 7, 8, 9; Implementation Decisions: settings, Hover, `docs/behavior.md`; Testing Decisions: Hover). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Scope: hover; Acceptance 9).

**Blocked by:** None (can start immediately).

- [x] Settings read `hoverEnabled` as `true` and `hoverModifier` as `shift` when never saved.
- [x] Driving the content script with synthetic pointer and keyboard events in jsdom: Shift held over a paragraph sends exactly that paragraph and no other; the translation renders under it.
- [x] After saving `hoverModifier: 'alt'`, Shift over a paragraph sends nothing and Alt sends it; `ctrl` works the same way.
- [x] With `hoverEnabled: false`, the modifier over a paragraph sends nothing.
- [x] Hovering an already-translated paragraph (by hover or by the page toggle) sends nothing; repeated keydown/mousemove over a paragraph whose translation is pending sends it only once.
- [x] Hover over excluded content (`code`, `pre`, `input`, `[contenteditable]`, `.notranslate`), over an extension-owned translation or error, or over a paragraph already in the target language sends nothing. With no API key, hover sends nothing.
- [x] A hover-translated paragraph follows the current display mode and style; a failed hover request shows the inline error with a working Retry.
- [x] After a hover translation, `getState` is `original`; toggling translates the rest without re-sending the hovered paragraph; toggling again restores the page byte-for-byte (body and root attributes), hover translations included.
- [x] `docs/behavior.md` gains `hoverEnabled` and `hoverModifier` in the settings table and a Hover translation section covering the rules above.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — settings default tests and new content-side hover tests (each criterion above, asserting what reaches the translate dependency) pass, plus all existing tests.
- `grep -q 'hoverModifier' docs/behavior.md && grep -qi 'hover translation' docs/behavior.md` — behavior doc records hover.
- `pnpm check:zip` — the extension still builds and zips.
- Manual (after merge, recorded as untested if not run): on a live site, hold Shift over a paragraph and see only it translated.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 211 tests passed (21 new hover tests in `utils/page-translator.test.ts`, settings default tests updated).
- `grep -q 'hoverModifier' docs/behavior.md && grep -qi 'hover translation' docs/behavior.md` — passed.
- `pnpm check:zip` — passed (valid Manifest V3 zip).
- Manual live-site check — not run (headless pipeline); recorded as untested.
- Implementation note: hovering a paragraph that shows an inline error sends nothing; its Retry button re-sends it.
