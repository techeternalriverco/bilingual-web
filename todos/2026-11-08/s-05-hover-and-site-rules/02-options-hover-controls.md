Status: completed
# 02: Turn hover translation on or off and pick its modifier on the options page

**What to build:** The options page gains a hover translation on/off switch and a modifier choice (Shift / Alt / Ctrl). Both show the saved value (defaults: on, Shift) and write changes to settings as `hoverEnabled` and `hoverModifier`; the content script already follows those settings live (Ticket 01), so a change on the options page takes effect on open pages without reload. All new labels live in the messages module.

**Source:** `specs/2026-11-08/05-hover-and-site-rules.md` (User Stories 4, 5, 6; Implementation Decisions: Options page; Testing Decisions: Popup and options). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Scope: hover; Acceptance 9).

**Blocked by:** 01: Hold the modifier over a paragraph to translate just that paragraph.

- [x] The options page shows a hover on/off switch reflecting `hoverEnabled` (on by default); toggling it saves the new value.
- [x] The options page shows a modifier choice with Shift, Alt, and Ctrl reflecting `hoverModifier` (Shift by default); choosing Alt saves `alt`, Ctrl saves `ctrl`.
- [x] Every new label is in the messages module; no UI text is hard-coded in the components.
- [x] `docs/behavior.md` states that the options page holds the hover switch and modifier choice.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — new options page tests (switch and modifier choice show the saved value and write the expected settings) pass, plus all existing tests.
- `grep -qi 'options page' docs/behavior.md && grep -q 'hoverEnabled' docs/behavior.md` — behavior doc records the controls.
- Manual (after merge, recorded as untested if not run): switch to Alt in options and confirm Shift no longer triggers hover on a live page while Alt does.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 217 tests passed (6 new in `entrypoints/options/HoverSettings.test.tsx`).
- `grep -qi 'options page' docs/behavior.md && grep -q 'hoverEnabled' docs/behavior.md` — passed.
- Manual live-site check — not run (headless pipeline); recorded as untested.
