Status: completed
# 04: Three translation styles, chosen in the popup and applied live

**What to build:** The popup gains a translation style control (None / Grey text / Dashed underline), shown while a key is set. The choice is saved to settings as `translationStyle` (`none` | `grey` | `dashedUnderline`, default `none`) and is the default for the next page. The content script applies a change to the current page at once, with no new request. The style is expressed as an extension-owned attribute on the document root and rules in the injected scoped stylesheet from Ticket 03: grey uses a mid-grey colour; dashed underline uses a dashed `text-decoration`; none adds no visual change beyond layout. Styles apply in both display modes. Restore removes the attribute and stylesheet with everything else.

**Source:** `specs/2026-11-08/04-display-modes-and-errors.md` (User Stories 3, 4, 5, 6, 7, 8; Implementation Decisions: settings, popup, Rendering, styles; Testing Decisions: Display, Popup, `docs/behavior.md`). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Scope: Display, Popup contents; Acceptance 8).

**Blocked by:** 03: Bilingual or translation-only mode, chosen in the popup and applied live.

- [x] Settings read `translationStyle` as `none` when never saved; the popup's style control shows the saved value and writes changes to settings.
- [x] Each of the three styles yields a distinct root attribute value, and the injected stylesheet gives translations a grey colour for `grey`, a dashed `text-decoration` for `dashedUnderline`, and neither for `none` (asserted on the stylesheet rules or computed style in jsdom).
- [x] Changing the style on a translated page restyles it with no new request; the style also applies in translation-only mode.
- [x] Restore removes the style attribute and stylesheet; `body.innerHTML` and the root element's attributes are byte-for-byte as before translating.
- [x] `docs/behavior.md` gains `translationStyle` in the settings table and a Translation styles section describing the three looks.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — settings default test, popup test (style control writes `translationStyle`), Page translator tests (distinct style per value, live restyle sends no request, restore byte-for-byte) pass, plus all existing tests.
- `grep -q 'translationStyle' docs/behavior.md && grep -qi 'dashed' docs/behavior.md` — behavior doc records the styles.
- `pnpm check:zip` — the extension still builds and zips.
- Manual (after merge, recorded as untested if not run): on a live page, look at all three styles in both modes.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 189 passed, including the settings default test, popup style-control test, and Page translator style tests (distinct root attribute and computed style per value, live restyle with no request in translation-only mode, restore removes attribute and stylesheet).
- `grep` behavior doc check — passed.
- `pnpm check:zip` — passed (valid Manifest V3 zip).
- Manual live-page check — not run (no browser in this session); recorded as untested.
