Status: completed
# 01: The floating button setting can be changed in the options page and the popup

**What to build:** A new setting `floatingButtonEnabled`, on by default, that the reader can change from a "Floating button" card in the options page and from a matching switch in the popup. Both show "Saved." feedback like every other setting, a never-saved setting reads as on, and the value reaches content scripts through the existing page settings push. No floating button exists yet; this Ticket only makes the setting real and live.

Follow the Spec's Implementation Decisions exactly:

- **Setting**: `floatingButtonEnabled: boolean`, default `true`, in `Settings` and `DEFAULT_SETTINGS`, so it reaches `PageSettings` and the `pageSettingsChanged` push. `isPageSettings` requires it to be a boolean.
- **Options page**: a new card after the Hover translation card, heading "Floating button", with a `Switch` labelled "Show floating translate button", help "A button at the right edge of every page that translates it with one click.", and `SavedStatus` feedback, saving with `saveSettings({ floatingButtonEnabled })`. Copy lives in `utils/messages.ts`.
- **Popup**: the same switch and `SavedStatus` row inside `ActivePageControls`, shown while a key is set, after the translation style control and before the site rule control. With no key the popup is unchanged.
- **Existing test updates**: tests that pin the full settings shape gain `floatingButtonEnabled` (`utils/messaging.test.ts` push expectation, `utils/settings.test.ts`, `utils/settings-values.test.ts`).
- **Docs**: `docs/behavior.md` gains the `floatingButtonEnabled` row (default on) in the Settings table, and Settings access lists it among the live settings.

**Source:** `specs/2026-11-09/16-floating-translate-button.md` (User Stories 17–21; Implementation Decisions: Setting, Options page, Popup, Existing test updates (settings shape), Docs (Settings table, Settings access); Testing Decisions: Messaging (`isPageSettings`), Options and popup, Setting (never-saved reads as `true`)). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 9, 15).

**Blocked by:** None (can start immediately).

- [ ] A never-saved `floatingButtonEnabled` reads as `true`.
- [ ] `isPageSettings` rejects page settings with a missing or non-boolean `floatingButtonEnabled`, and the `pageSettingsChanged` push carries it.
- [ ] The options page shows a "Floating button" card after Hover translation; toggling its switch saves `floatingButtonEnabled`, shows "Saved.", and reflects the saved value on reload.
- [ ] With a key set, the popup shows the same switch between the translation style and site rule controls; it saves, shows "Saved.", and reflects the saved value. With no key the popup is unchanged.
- [ ] Every existing test still passes with the new setting in the settings shape.
- [ ] `docs/behavior.md` lists `floatingButtonEnabled` with default on in the Settings table and among live settings in Settings access.

**Validation results:** `pnpm compile` passed; targeted suite passed (96 tests); `pnpm test` passed (422 tests); documentation grep found the table and live-settings entries. TDD seams: settings reads, validated runtime replies, and options/popup controls as specified; each new behavior was observed red before implementation. Full review is delegated to the pipeline Review Agent.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/settings-values.test.ts utils/settings.test.ts utils/messaging.test.ts entrypoints/options/App.test.tsx entrypoints/popup/App.test.tsx` — default, shape guard, push, options card, and popup switch tests pass.
- `pnpm test` — the full suite passes.
- `grep -n "floatingButtonEnabled" docs/behavior.md` — the Settings table row and Settings access mention are present.
