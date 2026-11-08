Status: ready_for_agent
# 04: Three translation styles, chosen in the popup and applied live

**What to build:** The popup gains a translation style control (None / Grey text / Dashed underline), shown while a key is set. The choice is saved to settings as `translationStyle` (`none` | `grey` | `dashedUnderline`, default `none`) and is the default for the next page. The content script applies a change to the current page at once, with no new request. The style is expressed as an extension-owned attribute on the document root and rules in the injected scoped stylesheet from Ticket 03: grey uses a mid-grey colour; dashed underline uses a dashed `text-decoration`; none adds no visual change beyond layout. Styles apply in both display modes. Restore removes the attribute and stylesheet with everything else.

**Source:** `specs/2026-11-08/04-display-modes-and-errors.md` (User Stories 3, 4, 5, 6, 7, 8; Implementation Decisions: settings, popup, Rendering, styles; Testing Decisions: Display, Popup, `docs/behavior.md`). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Scope: Display, Popup contents; Acceptance 8).

**Blocked by:** 03: Bilingual or translation-only mode, chosen in the popup and applied live.

- [ ] Settings read `translationStyle` as `none` when never saved; the popup's style control shows the saved value and writes changes to settings.
- [ ] Each of the three styles yields a distinct root attribute value, and the injected stylesheet gives translations a grey colour for `grey`, a dashed `text-decoration` for `dashedUnderline`, and neither for `none` (asserted on the stylesheet rules or computed style in jsdom).
- [ ] Changing the style on a translated page restyles it with no new request; the style also applies in translation-only mode.
- [ ] Restore removes the style attribute and stylesheet; `body.innerHTML` and the root element's attributes are byte-for-byte as before translating.
- [ ] `docs/behavior.md` gains `translationStyle` in the settings table and a Translation styles section describing the three looks.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — settings default test, popup test (style control writes `translationStyle`), Page translator tests (distinct style per value, live restyle sends no request, restore byte-for-byte) pass, plus all existing tests.
- `grep -q 'translationStyle' docs/behavior.md && grep -qi 'dashed' docs/behavior.md` — behavior doc records the styles.
- `pnpm check:zip` — the extension still builds and zips.
- Manual (after merge, recorded as untested if not run): on a live page, look at all three styles in both modes.
