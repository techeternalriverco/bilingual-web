Status: completed
# 02: Region and hover on/off options are toggle switches

**What to build:** On the options page, the four page region options (Header, Footer, Navigation, Sidebar) and the "Hover translation" option appear as toggle switches (track and thumb) instead of checkboxes. Each switch keeps its label and help text, is reached with Tab, toggles with Space, shows the focus ring, and announces its on/off state to assistive technology. Each toggle saves the same value through the same save helper as today. The Switch component is reusable so the popup (Spec 12) can use it.

Follow the Spec's **Switch component** decision: `components/Switch.tsx` renders a native `<input type="checkbox" role="switch">` with its `<label>`, styled as a track and thumb by the switch styles in `assets/ui.css` from Ticket 01. It accepts the help text so the control keeps its `aria-describedby`. Native semantics give Space to toggle, focus, and the checked state. Region switches keep calling `saveTranslateRegion`; the hover switch keeps calling `saveSettings({ hoverEnabled })`. Defaults are unchanged (regions off, hover on).

**Docs:** in `docs/behavior.md`, the page regions line says four switches in the "Page regions" card (not checkboxes); the hover line keeps "Hover translation" on/off switch wording.

**Source:** `specs/2026-11-08/11-options-page-redesign.md` (User Stories 8, 9, 14, 15; Implementation Decisions: Switch component, Behaviour unchanged, Docs; Testing Decisions: Switches, Existing tests). Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md` (Acceptance 2, 5, 6).

**Blocked by:** 01 (Options page shows settings in four titled cards, styled by a shared light/dark stylesheet), which provides the cards and the switch styles.

- [x] Header, Footer, Navigation, Sidebar, and Hover translation are each `role="switch"` with their existing accessible names and their help text as accessible description; no `role="checkbox"` remains on the options page.
- [x] Each switch toggles with Space (via `user-event` keyboard) and with a click, and saves the same value as before (`translateRegions[region]`, `hoverEnabled`); the saved value is shown after reopening the page.
- [x] Defaults unchanged: region switches off, hover switch on.
- [x] Existing region and hover tests are updated only from `checkbox` to `switch` role queries (and structure); their save and default assertions stay.
- [x] `docs/behavior.md` describes the region options as four switches in the "Page regions" card.

## Validation results

- TDD at the Spec's agreed RTL keyboard seam: region switch tests failed before introducing Switch; hover test failed before migrating hover.
- Tab + Space tests pass for all five switches, including persistence after reopening. Existing click/default/storage assertions remain.
- `pnpm compile`: passed.
- `pnpm test`: 19 files, 357 tests passed.
- `pnpm check:zip`: passed.
- Page regions documentation grep: passed.
- Manual real-Chrome appearance/focus checks were not run in this terminal; tracked in the run's backlog before review handoff.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — switch role, Space toggle, and save tests pass; the existing suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- `grep -n "Page regions" docs/behavior.md | grep -qi switch` — the docs line names switches in the card.
- Manual (after merge, record as untested if not run): in real Chrome, switches look like switches in light and dark mode and Tab + Space toggles them with a visible focus ring.
