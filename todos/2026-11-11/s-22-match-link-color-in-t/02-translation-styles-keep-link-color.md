Status: ready_for_agent
# 02: Translation styles keep link color

**What to build:** Under the `grey` translation style, only the non-link translation text is grey; links in the translation keep the original link color. Under `dashedUnderline`, the whole translation is still underlined, links included, and links keep the original link color. Spinners and errors are unchanged.

Follow the Spec's Implementation Decisions exactly:

- **Styles**: the `grey` rule keeps applying to the translation span (non-link text stays `#808080`); links show their own color set by Ticket 01. `dashedUnderline` is unchanged apart from links keeping their color. No style rule targets links to make this work beyond the inline color from Ticket 01.
- **Docs**: `docs/behavior.md` Translation styles: grey and dashed underline keep link color.

**Source:** `specs/2026-11-11/22-match-link-color-in-translations.md` (User Stories 5, 6, 10, 12; Implementation Decisions: Styles, Docs Translation styles; Testing Decisions: Grey style, Dashed underline). Brief: `briefs/2026-11-11/14-match-link-color-in-translations.md` (Acceptance 3, 5, 7 Translation styles part).

**Blocked by:** 01 (Translated links take the original link's color).

- [ ] Grey style: the translated link's computed color equals the original link's, not `rgb(128, 128, 128)`, while the translation span's computed color is `rgb(128, 128, 128)`.
- [ ] Dashed underline style: the translated link's computed color equals the original link's.
- [ ] Restore after each case leaves `body.innerHTML` byte-for-byte.
- [ ] `docs/behavior.md` Translation styles states that grey and dashed underline keep link color.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts utils/page-display.test.ts`: grey and dashed underline link-color tests pass.
- `pnpm test`: the full suite passes.
- `pnpm check:zip`: the extension zip builds and passes its check.
- `sed -n '/^### Translation styles/,/^### Hover translation/p' docs/behavior.md | grep -i "link"`: the Translation styles link-color rule is present.
