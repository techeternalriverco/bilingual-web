Status: completed
# 01: The floating button sits at the stored vertical position

**What to build:** The floating button's height on the right edge comes from a new global setting, `floatingButtonTop`, instead of the fixed centre. With the default the button sits where it does today (vertically centred). A settings push with a new value moves the button in every open tab, a freshly created button starts at the stored value, and resizing the window keeps the same relative height while keeping the whole button inside the window. Nothing on the options page or popup shows this setting.

Follow the Spec's Implementation Decisions exactly:

- **Stored value**: `floatingButtonTop: number`, the button centre as a fraction of viewport height in `[0, 1]`, default `0.5`, in `Settings` and `DEFAULT_SETTINGS`, so it reaches `PageSettings`. `isPageSettings` requires a finite number in `[0, 1]`. Stored settings that lack the field read as `0.5`.
- **Applying the position**: the vertical offset is set on a positioned wrapper inside the shadow root, never as inline style on the host (whose `!important` `:host` rules would override it). Top = `floatingButtonTop × innerHeight − 20`, clamped to `[0, innerHeight − 40]`; `0` when `innerHeight < 40`. Recompute on settings pushes and on `resize` (listener removed on abort). The test handle exposes the wrapper so tests can read its `style.top`.
- **Proximity**: the existing near-detection (Spec 16) must use the applied vertical position, not the viewport centre, so the slide-in still triggers around the button wherever it sits.
- **Host box**: whatever host/wrapper layout is chosen, nothing outside the button's own 40 px box may intercept pointer events (page content beside and above/below the button stays clickable), and host page CSS still cannot change the button's look.
- **Docs**: `docs/behavior.md` Settings table gains the `floatingButtonTop` row (number fraction, default `0.5`, not shown in the UI); the Floating button section says the vertical position comes from that global value shared by all sites, instead of "vertically centred".

**Source:** `specs/2026-11-09/17-drag-the-floating-button.md` (User Stories 5–9, 11; Implementation Decisions: Stored value, Applying the position, Docs; Testing Decisions: Persistence, Resize, Messaging). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 6, 12, 15).

**Blocked by:** None (can start immediately).

- [x] `getSettings()` with nothing stored returns `floatingButtonTop: 0.5`; `PageSettings` carries it.
- [x] `isPageSettings` rejects a missing, non-finite, below-0, or above-1 `floatingButtonTop`.
- [x] A settings push with `floatingButtonTop: 0.2` places the wrapper's top at `0.2 × innerHeight − 20`; a fresh `createFloatingButton` with that setting starts there.
- [x] Values near 0 or 1 clamp the wrapper top to `[0, innerHeight − 40]`; `innerHeight < 40` gives top `0`.
- [x] Changing `innerHeight` and dispatching `resize` keeps the fraction and the clamp; after abort, `resize` no longer moves it.
- [x] Near-detection follows the applied position (a pointer within 48 px of a button placed at 0.2 sets `near`; one at the viewport centre far from it does not).
- [x] A click on page content directly above or below the button reaches the page.
- [x] `docs/behavior.md` has the `floatingButtonTop` row and the updated position text.

**Validation:**
- `pnpm compile` — type check passes with the new field.
- `pnpm test utils/settings.test.ts utils/settings-values.test.ts utils/messaging.test.ts utils/floating-button.test.ts` — default, validation, position, clamp, resize, proximity, and click-through tests pass.
- `pnpm test` — the full suite passes (including `utils/content-imports.test.ts`).
- `pnpm check:zip` — the bundle builds and packages.

**Validation results:**
- TDD seams: `getSettings`/`toPageSettings`, page-settings messaging, and `createFloatingButton`, as agreed in the Spec. Observed failing default, invalid-message, and position tests before implementation; all pass now.
- `pnpm compile`: passed.
- Targeted four test files: 96 tests passed.
- `pnpm test`: 465 tests passed across 22 files, including the content import boundary.
- `pnpm check:zip`: passed; valid Manifest V3 package.
- jsdom verifies CSS pointer-event isolation and page click delivery, but does not perform layout hit testing; real Chrome hit testing remains part of the post-merge manual check.
