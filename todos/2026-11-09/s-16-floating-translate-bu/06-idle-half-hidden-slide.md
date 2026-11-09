Status: completed
# 06: The idle floating button is half hidden and slides in on approach or focus

**What to build:** While idle the floating button sits half off the right edge of the window, so it does not cover what the reader is reading. It slides fully into view when the pointer comes within 48 px of its visible area, when hovered, or when it has keyboard focus, and slides back afterwards. Nothing outside the button's own box intercepts pointer events, so page content beside it stays clickable.

Follow the Spec's Implementation Decisions exactly:

- **Look**: idle `right: 0`, `transform: translateX(50%)`. A passive, capture-phase `pointermove` listener on `document` (removed on abort) toggles a `near` class inside the shadow root when the pointer is within 48 px of the button's visible area, computed from the 40 px size constant and the vertical position, not measured rects. The `near` class, `:host(:hover)`, and `button:focus-visible` slide it to `translateX(0)`. Transition 150 ms; none under `prefers-reduced-motion: reduce`.
- **Docs**: the "Floating button" section in `docs/behavior.md` describes the idle half-hidden position and the approach/hover/focus slide.

**Source:** `specs/2026-11-09/16-floating-translate-button.md` (User Stories 9–11; Implementation Decisions: Look (idle offset, near detection, transition); Testing Decisions: Near). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 1, 16).

**Blocked by:** 03: A floating button on the page toggles translation and shows a badge.

- [x] A `pointermove` within 48 px of the button's visible area adds the `near` class; one farther away removes it.
- [x] A click on page content beside the button reaches the page.
- [x] The shadow stylesheet sets the idle `translateX(50%)`, slides to `translateX(0)` for `near`, `:host(:hover)`, and `button:focus-visible`, and drops the transition under `prefers-reduced-motion: reduce`.
- [x] After abort, `pointermove` no longer changes the class.
- [x] `docs/behavior.md` describes the idle position and the slide.

**Validation results:** `pnpm compile` passed; floating-button suite passed (18 tests); `pnpm test` passed (448 tests); `pnpm check:zip` passed. TDD seams: proximity pointer events and the shadow stylesheet specified in the Spec; both proximity and slide-style assertions were observed red before implementation. Near/far movement, post-abort inertness, and page click-through are covered. Chrome real-page idle/approach/keyboard-focus visuals are deferred until after merge and recorded in the backlog before handoff.

**Review round 1 fixes:** Reproduced both findings with failing tests before changing code. Proximity now uses `document.documentElement.clientWidth/clientHeight`, with exact 48 px boundaries and scrollbar exclusion covered. Document `pointerout`/`mouseout` with a null related target and window `blur` clear proximity; interior transitions retain it and abort removes all three listeners. `pnpm compile`, `pnpm test utils/floating-button.test.ts` (22 tests), `pnpm test` (452 tests), and `pnpm check:zip` all passed. Classic-scrollbar rendering and window-leave behavior in real Chrome remain manual follow-ups.

**Review round 2 fix:** Reproduced the quirks-mode regression red with `BackCompat`, a 5000 px root height, and a 600 px body viewport. Proximity now uses the CSSOM viewport element (body in quirks mode, root in standards mode), falling back to root when body is absent. Tests cover exact horizontal/vertical 48 px boundaries in quirks mode and the missing-body fallback. `pnpm compile`, `pnpm test utils/floating-button.test.ts` (24 tests), `pnpm test` (454 tests), and `pnpm check:zip` all passed. Real Chrome quirks-mode rendering remains a manual follow-up.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/floating-button.test.ts` — near/far, click-through, stylesheet, and abort tests pass in jsdom.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- Manual (after merge, recorded as untested if not done): in Chrome on `x.com` and a news article, the idle button is half hidden, does not cover content, and slides in on approach and on Tab focus.
