Status: ready_for_planning
# Drag the floating button

Brief: `briefs/2026-11-09/10-floating-translate-button.md`

Depends on:
- `specs/2026-11-09/16-floating-translate-button.md`: the floating button module `utils/floating-button.ts`, its shadow-root button, its fixed vertical position, and the page-settings plumbing it reads.

## Problem Statement

The floating button sits at a fixed height on the right edge. On some sites that spot covers a control or text the reader needs, and there is no way to move it.

## Solution

The reader drags the button up or down along the right edge. The new height is remembered for every site and survives browser restarts. A press that barely moves still counts as a click and toggles the page.

## User Stories

1. As a reader, I want to drag the button up or down, so that it stops covering what I need.
2. As a reader, I want it to stay on the right edge while I drag, so that it never wanders into the page.
3. As a reader, I want dragging not to toggle the page, so that moving it does not translate.
4. As a reader, I want a press with negligible movement to toggle, so that a shaky click still works.
5. As a reader, I want the dragged position kept after a reload, so that I set it once.
6. As a reader, I want the same position on every site, so that I always know where it is.
7. As a reader, I want the position to survive browser restarts, so that it stays where I put it.
8. As a reader, I want the button kept fully inside the window's height, so that I can always reach it.
9. As a reader resizing the window, I want the button to keep its relative height and stay inside the window, so that it is never lost off-screen.
10. As a reader, I want other open tabs to pick up the new position, so that every tab agrees.
11. As a maintainer, I want `docs/behavior.md` to describe dragging and the stored position, so that later work keeps it.

## Implementation Decisions

- **Stored value**: `floatingButtonTop: number`, the button centre's vertical position as a fraction of the viewport height in `[0, 1]`, default `0.5`, added to `Settings` and `DEFAULT_SETTINGS`, so it reaches `PageSettings`. `isPageSettings` requires a finite number in `[0, 1]`. It is not shown on the options page or popup.
- **Writing from a page**: content scripts cannot read or write storage. A new message `{ type: 'saveFloatingButtonTop', top: number }` from the content script is handled by a background listener in `utils/messaging.ts` that receives `saveSettings` as an injected dep (like `listenForPageSettings({ getSettings, watchSettings })`, so `messaging.ts` never imports `utils/settings.ts` at runtime and `utils/content-imports.test.ts` stays green), wired in `entrypoints/background.ts`. It validates `top` (finite, clamped to `[0, 1]`) and calls `saveSettings({ floatingButtonTop })`. The existing settings push then delivers it to every tab. The listener writes only this one field.
- **Drag**: in `utils/floating-button.ts`, `pointerdown` on the button records the start point and calls `setPointerCapture`. Once the pointer has moved more than 4 px vertically from the start, the gesture is a drag: the button moves by the pointer's vertical delta from the start (not centring on `clientY`), clamped so the whole 40 px button stays inside `[0, innerHeight]`, and the button stays fully slid in during the drag. Horizontal movement is ignored. On `pointerup` after a drag, the click that follows is suppressed (no toggle), and the new fraction is sent with `saveFloatingButtonTop`. A gesture that never passes 4 px is a normal click and toggles as in the earlier Spec. `pointercancel` ends a drag without saving. Like the click, the button's pointer events are stopped from propagating to host page listeners.
- **Applying the position**: the vertical offset is set on an element inside the shadow root (a positioned wrapper around the button), never as inline style on the host, whose `!important` `:host` rules would override it. Its top is `floatingButtonTop × innerHeight − 20` (the 40 px button constant from Spec 16), clamped to `[0, innerHeight − 40]`; when `innerHeight < 40` the top is 0. The centre fraction saved after a drag is therefore within `[20/innerHeight, 1 − 20/innerHeight]`. It is recomputed on settings pushes and on `resize`. A push that arrives during a drag is applied after the drag ends.
- **Keyboard**: no keyboard drag (Brief Scope is pointer drag); Enter and Space still toggle.
- **Docs**: `docs/behavior.md` Floating button section adds dragging (vertical only, 4 px click threshold, clamping, no toggle on drag), the stored `floatingButtonTop` fraction shared by all sites, and that pages write it only through the background's `saveFloatingButtonTop` message. The Settings table gains the `floatingButtonTop` row; Settings access notes the one page-originated write.

## Testing Decisions

- Good tests drive `createFloatingButton` in jsdom with `PointerEvent` (present in jsdom 31), stub `setPointerCapture` and `releasePointerCapture` (absent in jsdom), dispatch the `click` that follows `pointerup` by hand (jsdom does not synthesize it), and assert the wrapper's `style.top` through the test handle, the toggle calls, and the save message.
- Drag: pointerdown, move 100 px down, pointerup: the button moved by 100 px, `toggle` was not called, and `saveFloatingButtonTop` was sent with the expected fraction.
- Threshold: a press that moves 3 px and releases toggles and sends no save.
- Clamp: dragging past the top or bottom keeps the button fully inside the viewport and saves the clamped centre fractions: at jsdom's default `innerHeight` of 768, `20/768 ≈ 0.026` and `748/768 ≈ 0.974`.
- Horizontal: horizontal pointer movement does not move the button sideways.
- Persistence: a settings push with `floatingButtonTop: 0.2` places the wrapper's top at `0.2 × innerHeight − 20`; a fresh `createFloatingButton` with that setting starts there (stands in for reload and another site, since the value is global).
- Resize: changing `innerHeight` and dispatching `resize` keeps the fraction and the clamp.
- Background: the `saveFloatingButtonTop` listener saves a valid value, clamps an out-of-range one, ignores a non-number, and changes no other setting.
- Messaging: `isPageSettings` rejects a missing, non-finite, or out-of-range `floatingButtonTop`.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual check after merge: in Chrome, drag the button, reload, open another site: it sits at the dragged height; a quick click still toggles.

## Out of Scope

- Horizontal dragging, left-edge docking, per-site positions, keyboard repositioning, and any UI to reset the position (Brief Out of scope or not required).
