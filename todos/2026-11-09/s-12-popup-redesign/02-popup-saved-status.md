Status: completed
# 02: Every popup select shows "Saved." or a failure message next to it

**What to build:** In the popup, after a change to Display mode, Translation style, or the site rule is saved, an inline status in that control's row reads "Saved." for about 2 s, then clears. If the save fails, it reads "Couldn't save. Try again." until the next change of that control. What each select saves, including the site rule's "Default" removing the hostname's entry, is unchanged.

Follow the Spec's **Saved status** decision: each select uses the shared saved-status component and hook from Spec 11 (`components/SavedStatus.tsx`), awaiting the save promise the settings helpers already return. No save helper, storage key, message string, or default changes. `docs/behavior.md` already states the save-feedback rule for both pages; check it still reads true for the popup and change it only if it does not.

**Source:** `specs/2026-11-08/12-popup-redesign.md` (User Story 4; Implementation Decisions: Saved status, Behaviour unchanged; Testing Decisions: Saved status). Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md` (Acceptance 2, 6).

**Blocked by:** 01 (Popup uses the shared light/dark stylesheet with the translate button as its primary action), so the status sits in the final popup rows.

- [x] After a change to each of Display mode, Translation style, and the site rule resolves, a `role="status"` in that control's row reads "Saved.", and it clears after about 2 s (fake timers).
- [x] With `fakeBrowser.storage.local.set` made to reject once, the status reads "Couldn't save. Try again." for each of the three selects, and stays until the next change of that control.
- [x] Each select saves the same values as before; existing popup tests change only for changed text or structure.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test entrypoints/popup` — saved, clear-after-delay, and failure tests for all three selects pass, and the existing popup tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- Manual (after merge, record as untested if not run): in real Chrome, change each popup select and see "Saved." next to it; a screen reader announces it.

## Validation results

- TDD seam agreed in the Spec: popup select changes and their rendered live statuses. Added one select's confirmation test, observed red, wired the shared hook/component, observed green, and repeated for the other two selects.
- Each select's test confirms no feedback before the save promise resolves, polite "Saved." feedback on resolution, persistence at 1,999 ms, and clearing at 2,000 ms.
- Each select's rejection test confirms "Couldn't save. Try again." remains after 10 s, clears on the next change, and becomes "Saved." when that retry resolves. Other controls' statuses remain unchanged.
- `pnpm compile`: passed.
- `pnpm test entrypoints/popup`: 26 tests passed, including existing saved-value and site-rule Default-removal coverage.
- `pnpm test`: 380 tests passed across 20 files.
- `pnpm check:zip`: passed.
- `git diff --check`: passed.
- `docs/behavior.md` already documents the implemented feedback contract accurately; no text change required.
- Manual Chrome feedback and screen-reader announcements are untested, tracked in backlog `2026-11-09-s-12-popup-redesign-01`.
- Automated final validation performed by internal validator; full pipeline review follows this commit.

### Review round 1 regression validation

- After the Ticket 01 loading-slot correction, reran `pnpm compile`, `pnpm test entrypoints/popup` (27 tests), `pnpm test` (381 tests across 20 files), and `pnpm check:zip`: all passed.
- All six success/failure feedback tests remain passing. No saved-status code changes were required.
