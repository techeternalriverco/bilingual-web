Status: ready_for_planning
# Pre-translate one screen ahead

Brief: `briefs/2026-11-08/05-pre-translate-one-screen-ahead.md`

## Problem Statement

Page translation only requests paragraphs within 200 px of the visible area, about one or two paragraphs. An OpenRouter request can take several seconds, so a reader scrolling at a normal pace often reaches text whose translation has not arrived and has to wait.

## Solution

Translation reads ahead by one full viewport height below the visible area, so the next screen of paragraphs is usually translated before it scrolls into view. Above the visible area the read-ahead stays at 200 px. The distance follows the viewport's current height, so a taller window reads further ahead. Nothing else about translation changes.

## User Stories

1. As a reader, I want the next screen of paragraphs translated before I scroll to it, so that I rarely wait for a translation.
2. As a reader with a tall window, I want the read-ahead to grow with my window, so that it still covers one full screen.
3. As a reader who resizes the window, I want the read-ahead to follow the new height, so that it stays one screen.
4. As a user paying per token, I want the read-ahead above the visible area kept at 200 px, so that scrolling back up doesn't pay for much extra text.
5. As a user paying per token, I want paragraphs more than one screen below still left unsent, so that a long page doesn't translate all at once.
6. As a user, I want each paragraph still sent at most once per translation run, so that read-ahead never pays twice.
7. As a user, I want batching, concurrency, the cache, the target-language skip, page regions, and the spinner unchanged, so that only the distance differs.
8. As a maintainer, I want `docs/behavior.md` to state the read-ahead, so that later changes keep it.

## Implementation Decisions

- The page run's viewport `IntersectionObserver` root margin changes from `200px 0px` to `200px 0px 100% 0px` (top, right, bottom, left). In Chromium, top and bottom percentage margins resolve against the root's current height on every intersection update (`intersection_geometry.cc`), so the bottom read-ahead is one current viewport height, including after a resize, with no resize listener. The W3C text says percentages use the root's width; this relies on Chrome's behavior, which is fine because the extension ships for Chrome only.
- The exported root-margin constant keeps one definition and is the only place the value lives. Its doc comment is rewritten to: read ahead one viewport height below and 200 px above.
- Nothing else in the page run changes: paragraphs are still unobserved once requested, so each is sent at most once per run.
- Known limit: `rootMargin` only grows the root. A page whose article scrolls inside its own `overflow` container gets no read-ahead (today's 200 px does not apply there either). This is accepted and written into the docs; no `scrollMargin` is added, since the Brief keeps every other rule unchanged.
- `docs/behavior.md` Viewport gating: the whole first bullet (root margin `200px 0px` and "just below the fold") is rewritten to state the read-ahead (one viewport height below, 200 px above, follows the current viewport height) the trade-off (some text the user never reaches is translated), and the inner-scroll-container limit.

## Testing Decisions

- Good tests assert behavior through the existing fake `IntersectionObserver`: what root margin the page run passes, and which paragraphs reach the `translate` stub when the fake reports intersection.
- Root margin: the existing test `'watches the viewport with a 200px vertical root margin'` is renamed (for example `'reads ahead one viewport height below and 200px above'`) and asserts `200px 0px 100% 0px`.
- Send-once: a paragraph reported intersecting twice is sent once (existing tests keep covering this; keep them passing).
- jsdom does not compute layout, so Acceptance 1-3 distances are backed by the root margin value and the IntersectionObserver contract, not by a geometric test.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual checks after merge: in real Chrome, scroll a long article at a normal reading pace and confirm paragraphs rarely show a spinner on arrival; in DevTools Network, confirm requests go out about one screen ahead and nothing far below is requested.

## Out of Scope

- A read-ahead setting, read-ahead by paragraph count, translating the whole page at once, and any change to batch size, concurrency, timeouts, or the cache (Brief Out of scope).
