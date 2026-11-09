Status: completed
# 03: The reader drags the floating button along the right edge

**What to build:** The reader presses the floating button and drags it up or down; it follows the pointer vertically along the right edge, stays fully in view and fully inside the window, and on release its new height is saved for every site. Dragging never toggles the page. A press that barely moves is still a click and toggles exactly as before. Enter and Space still toggle; there is no keyboard repositioning.

Follow the Spec's Implementation Decisions exactly:

- **Drag**: `pointerdown` on the button records the start point and calls `setPointerCapture`. Once the pointer has moved more than 4 px vertically from the start, the gesture is a drag: the button moves by the pointer's vertical delta from the start (not centring on `clientY`), clamped so the whole 40 px button stays inside `[0, innerHeight]`, and stays fully slid in during the drag. Horizontal movement is ignored. On `pointerup` after a drag, the following `click` is suppressed (no toggle) and the new centre fraction is sent with the `saveFloatingButtonTop` helper from Ticket 02. A gesture that never passes 4 px is a normal click. `pointercancel` ends a drag without saving. The button's pointer events do not propagate to host page listeners.
- **Pushes during a drag**: a settings push that arrives during a drag is applied after the drag ends.
- **Docs**: `docs/behavior.md` Floating button section adds dragging: vertical only, 4 px click threshold, clamping inside the window, no toggle on drag, saved globally on release.

**Source:** `specs/2026-11-09/17-drag-the-floating-button.md` (User Stories 1–4, 8, 11; Implementation Decisions: Drag, Applying the position, Keyboard, Docs; Testing Decisions: Drag, Threshold, Clamp, Horizontal). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 6, 11, 16).

**Blocked by:** 01: The floating button sits at the stored vertical position; 02: Pages save the button position through the background.

Testing notes (from the Spec): drive `createFloatingButton` in jsdom with `PointerEvent`, stub `setPointerCapture`/`releasePointerCapture` (absent in jsdom), and dispatch the `click` after `pointerup` by hand (jsdom does not synthesize it).

- [x] pointerdown, move 100 px down, pointerup, click: the wrapper top moved by 100 px, `toggle` was not called, and `saveFloatingButtonTop` was sent with the expected fraction.
- [x] A press that moves 3 px and releases toggles and sends no save.
- [x] Dragging past the top or bottom keeps the button fully inside the viewport and saves `20/768` and `748/768` at jsdom's default `innerHeight`.
- [x] Horizontal pointer movement does not move the button sideways and does not by itself start a drag.
- [x] `pointercancel` during a drag saves nothing, and the next plain click still toggles.
- [x] The button stays fully slid in during a drag.
- [x] A settings push during a drag does not move the button until the drag ends, then applies.
- [x] Host page `pointerdown`/`pointermove`/`pointerup` listeners do not receive the button's events.
- [x] Enter and Space still toggle.
- [x] `docs/behavior.md` describes dragging.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/floating-button.test.ts` — drag, threshold, clamp, horizontal, cancel, push-during-drag, propagation, and keyboard tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- Manual (after merge, recorded as untested if not done): in Chrome, drag the button, reload, open another site: it sits at the dragged height; a quick click still toggles.

**Validation results:**
- TDD seam: `createFloatingButton` through PointerEvent gestures and the runtime messaging boundary, as agreed in the Spec. Observed red-to-green for capture/delta movement, the 4 px threshold, clamping, cancellation, deferred settings pushes, fully revealed dragging, capture loss, and short-viewport saves.
- Independent Validator (`result:validate-drag#1`): all four commands exited 0; no source edits.
- `pnpm compile`: passed.
- `pnpm test utils/floating-button.test.ts`: 46 tests passed, including keyboard activation, horizontal motion, event containment, abort, and multiple pointers.
- `pnpm test`: 493 tests passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 package.
- Manual Chrome checks remain untested as scheduled after merge; recorded in `backlog/backlog.jsonl` as `2026-11-09-s-17-drag-the-floating-but-01`. jsdom cannot verify native pointer capture, real click synthesis, or layout hit testing.
- Non-blocking save-feedback gap recorded as `2026-11-09-s-17-drag-the-floating-but-02`; no new error UI is required by this Spec.

**Review round 1:**
- Fixed the stuck gesture when fullscreen or a visibility settings push removes the host mid-drag. Cancellation clears gesture/click-suppression state, releases capture only while held, and applies the latest deferred position without saving.
- Added regression cases for both hiding paths, remounting, harmless unpressed movement, resize/settings updates, and a fresh successful drag. Both cases failed before the fix and pass now.
- Named the 4 px threshold `DRAG_THRESHOLD`. Other non-blocking review observations are recorded in backlog records `2026-11-09-s-17-drag-the-floating-but-03` through `-06`.
- Independent Validator (`result:validate-drag#2`): `pnpm compile`, targeted floating-button tests (48), full suite (495 across 22 files), and `pnpm check:zip` all exited 0. No code edits by the Validator.
- Real Chrome checks remain deferred and tracked by backlog record `2026-11-09-s-17-drag-the-floating-but-01`.
