Status: completed
# 03: Every options change shows "Saved." or a failure message next to it

**What to build:** On the options page, after any change is saved (Model, Target language, each region switch, Hover translation, Hover modifier key), an inline status next to that control reads "Saved." for about 2 s, then clears. If the save fails, it reads "Couldn't save. Try again." until the next change of that control. The API key still saves only when Save is pressed; after its save the same status appears next to the key form, including the failure text when the save rejects (today `ApiKeyField` awaits the save with no catch). The SavedStatus component is reusable so the popup (Spec 12) can use it.

Follow the Spec's **Saved status** decision: `components/SavedStatus.tsx` is an inline `role="status"` (polite) element next to each control. It uses the existing `messages.saved` ("Saved.") and a new messages string "Couldn't save. Try again.". The components await the save promises the settings helpers already return; no save helper, storage key, or default changes.

**Docs:** in `docs/behavior.md`, add a line under Settings stating the save-feedback rule: on both pages every change shows "Saved." for about 2 s after it is saved, or "Couldn't save. Try again." until the next change when it fails; the API key shows it after Save.

**Source:** `specs/2026-11-08/11-options-page-redesign.md` (User Stories 5, 10, 11, 15; Implementation Decisions: Saved status, Behaviour unchanged, Docs; Testing Decisions: Saved status, Existing tests). Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md` (Acceptance 2, 6).

**Blocked by:** 02 (Region and hover on/off options are toggle switches), so the status sits next to the final switch controls.

- [x] After each control's change resolves (Model, Target language, a region switch, Hover translation, Hover modifier key), a `role="status"` in that control's row reads "Saved.", and it clears after about 2 s (fake timers).
- [x] With `fakeBrowser.storage.local.set` made to reject once, the status reads "Couldn't save. Try again." for a switch, a select, and the API key form, and stays until the next change of that control.
- [x] The API key shows "Saved." only after Save is pressed, not while typing; typing after a save clears it as today.
- [x] Every setting saves the same values as before; existing tests change only for changed text or structure.
- [x] `docs/behavior.md` states the save-feedback rule with both texts and the about 2 s duration.

## Validation results

- TDD used the Spec's agreed RTL status/storage boundary seam: deferred select saves, two-second clearing, rejection feedback, each region, hover controls, the model picker, and the API key were added in vertical slices.
- A delayed-key regression test failed before stale completion guards: typing a newer draft during Save now keeps that draft and clears obsolete feedback.
- Browser storage is stubbed only at `fakeBrowser.storage.local.set`; save helpers and storage defaults are unchanged.
- Local targeted checks: `pnpm compile`, `pnpm test entrypoints/options` (50 tests), and `pnpm test assets/ui.test.js` (3 tests) passed.
- Final independent validation (`result:options-final-checks#1`): `pnpm compile` exit 0; `pnpm test` exit 0 (20 files, 372 tests); `pnpm check:zip` exit 0 (valid Manifest V3 ZIP, 94.75 kB). No failures or unexpected working-tree changes.
- All Ticket-specific documentation/import grep checks passed, including the corrected literal failure message. ZIP inspection confirms options CSS is present and no content-script CSS is emitted.
- Manual Chrome/screen-reader/unassisted-setup checks are untested, tracked by `2026-11-09-s-11-options-page-redesign-01` in `backlog/backlog.jsonl`.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — saved, clear-after-delay, and failure tests for a switch, a select, the model picker, and the API key form pass; the existing suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- `grep -q "Couldn't save. Try again." docs/behavior.md` — the docs record the rule.
- Manual (after merge, record as untested if not run): in real Chrome, change each option and see "Saved." next to it; a screen reader announces it.
