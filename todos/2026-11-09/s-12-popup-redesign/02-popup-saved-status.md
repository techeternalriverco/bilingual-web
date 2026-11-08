Status: ready_for_agent
# 02: Every popup select shows "Saved." or a failure message next to it

**What to build:** In the popup, after a change to Display mode, Translation style, or the site rule is saved, an inline status in that control's row reads "Saved." for about 2 s, then clears. If the save fails, it reads "Couldn't save. Try again." until the next change of that control. What each select saves, including the site rule's "Default" removing the hostname's entry, is unchanged.

Follow the Spec's **Saved status** decision: each select uses the shared saved-status component and hook from Spec 11 (`components/SavedStatus.tsx`), awaiting the save promise the settings helpers already return. No save helper, storage key, message string, or default changes. `docs/behavior.md` already states the save-feedback rule for both pages; check it still reads true for the popup and change it only if it does not.

**Source:** `specs/2026-11-08/12-popup-redesign.md` (User Story 4; Implementation Decisions: Saved status, Behaviour unchanged; Testing Decisions: Saved status). Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md` (Acceptance 2, 6).

**Blocked by:** 01 (Popup uses the shared light/dark stylesheet with the translate button as its primary action), so the status sits in the final popup rows.

- [ ] After a change to each of Display mode, Translation style, and the site rule resolves, a `role="status"` in that control's row reads "Saved.", and it clears after about 2 s (fake timers).
- [ ] With `fakeBrowser.storage.local.set` made to reject once, the status reads "Couldn't save. Try again." for each of the three selects, and stays until the next change of that control.
- [ ] Each select saves the same values as before; existing popup tests change only for changed text or structure.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test entrypoints/popup` — saved, clear-after-delay, and failure tests for all three selects pass, and the existing popup tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- Manual (after merge, record as untested if not run): in real Chrome, change each popup select and see "Saved." next to it; a screen reader announces it.
