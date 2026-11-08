Status: ready_for_planning
# Translating spinner

Brief: `briefs/2026-11-08/03-translating-spinner.md`

## Problem Statement

Paragraphs are translated as they scroll into view, and an OpenRouter request can take several seconds. Meanwhile nothing changes on the page, so the user cannot tell whether translation is working, slow, or did nothing, and may press the toggle again or give up.

## Solution

When a paragraph has been queued for translation and has no translation or error after 300 ms, a small spinner appears exactly where its translation will appear. The translation or inline error replaces it when the result arrives; a result within 300 ms (for example from the cache) shows no spinner at all. Restore removes every spinner. The spinner is a CSS-only ring in the paragraph's own text colour at reduced opacity, hidden from screen readers, and a static "…" when the user prefers reduced motion.

## User Stories

1. As a reader, I want a spinner under a paragraph that is being translated, so that I know translation is under way.
2. As a reader, I want the spinner where the translation will appear, so that my eye is already in the right place.
3. As a reader, I want the translation to replace the spinner as soon as it arrives, so that nothing lingers.
4. As a reader, I want an inline error to replace the spinner when a request fails, so that I see the failure in the same spot.
5. As a reader, I want no spinner for translations that arrive within 300 ms, so that cached paragraphs don't flash.
6. As a reader, I want Retry to show the spinner while the retried request is still pending after 300 ms, so that I know the retry is running.
7. As a reader, I want hover translation to show the same spinner, so that single-paragraph translation gives the same feedback.
8. As a reader, I want spinners on paragraphs translated by an `always` site rule and on content added later, so that every path behaves the same.
9. As a reader, I want restore to remove every spinner and leave the page exactly as before, so that restore still means the original page.
10. As a reader of any site, I want the spinner in the paragraph's own text colour at reduced opacity, so that it suits light and dark sites.
11. As a screen-reader user, I want spinners hidden from assistive technology, so that they add no noise.
12. As a user who prefers reduced motion, I want a static "…" instead of a spinning ring, so that nothing animates.
13. As a reader in translation-only mode, I want the original text to stay visible while its spinner shows, so that the paragraph never goes blank.
14. As a user paying per token, I want spinners never sent for translation and never treated as new content, so that they cost nothing.

## Implementation Decisions

- **Pending mark**: a `span` with `display: block`, the attribute `data-bilingual-web-pending`, and `aria-hidden="true"`, appended as the paragraph's last child, the same position translations and errors use. It holds no text node; the ring and the reduced-motion "…" are drawn by CSS (`::before` / `::after` content), so its `textContent` is empty.
- **Timing**: the translation session starts a 300 ms timer for a paragraph when it hands the paragraph to the batcher (initial send and Retry alike, so every path is covered: toggle, `always` rule, dynamic content, hover, Retry). If the paragraph's translation or error is shown before the timer fires, the timer is cancelled and no spinner appears. Timers and spinner elements live in in-memory maps, never in the DOM.
- **Per batch result**: the 300 ms rule applies to when a paragraph's result reaches the page, which is when its batch is answered. A fully cached batch is answered fast and shows no spinner. A cached paragraph that shares a batch with cache misses arrives with that batch (`docs/behavior.md` Translation cache) and may show a spinner; batching and caching are unchanged (Brief Out of scope).
- **Budget**: the 300 ms starts at hand-off to the batcher, so it includes the 100 ms batch debounce, leaving 200 ms for messaging to the background and the cache lookup of a fully cached batch.
- **Replacement**: inserting a translation or an inline error first removes the paragraph's spinner. On Retry the existing inline error stays (its button disabled) until the 300 ms timer fires; then the spinner replaces the error. A result within 300 ms replaces the error directly.
- **Restore**: ending the session cancels every pending timer and removes every spinner with the other inserted elements, keeping the byte-for-byte restore rule.
- **Exclusion**: the pending attribute joins the extension-owned selectors in the paragraph collector's exclusion list, so spinners are never collected as paragraphs and mutations that add them never queue new paragraphs.
- **Look** (in the existing injected stylesheet, which must be present for every path that can show a spinner, hover included): a ring about `1em` tall and wide drawn with a `currentColor` border, one transparent side, `opacity: 0.4`, rotating via a keyframe animation. Under `@media (prefers-reduced-motion: reduce)` the ring and animation are replaced by a static "…" in `currentColor` at the same opacity. All rules use `!important` and extension-owned selectors only, like the existing style rules.
- **Translation-only mode**: no change needed; a paragraph is only marked translated (which hides its original) when its translation is inserted, so its original stays visible while pending. A test pins it.
- **Docs**: `docs/behavior.md` gains a "Pending spinner" section with these rules (300 ms, per batch result, position, replacement, Retry, restore, exclusion, look, reduced motion, accessibility), and the Insertion and restore section lists the spinner among inserted elements restore removes. The Errors → Retry section is rewritten: the error stays (button disabled) for up to 300 ms, the spinner then replaces it, and on result the spinner, or the error if no spinner showed yet, is replaced by the translation or a fresh error. The doc comment on the session's retry function is updated to match.

## Testing Decisions

- Good tests drive the page translator through jsdom with fake timers (`vi.useFakeTimers`) and a controllable `translate` stub, and assert the DOM.
- Slow result (stub resolves after 1 s): no spinner before 300 ms, a spinner as the paragraph's last child after 300 ms, replaced by the translation at the same position on resolve.
- Fast result (stub resolves within 200 ms of the batch flush): no spinner at any point (assert with a `MutationObserver` or by checking at every tick).
- Failure after 300 ms: spinner replaced by the inline error. Retry with a slow stub: error stays before 300 ms, spinner after, translation on resolve.
- Hover, `always` rule on load, and appended content: each shows the spinner past 300 ms.
- Restore while spinners show and timers are pending: no spinner afterwards, no spinner appears later when the timers would have fired, and `body.innerHTML` and root attributes are byte-for-byte as before.
- Exclusion: a paragraph collector test that the pending mark is never collected; a page translator test that inserting spinners queues no extra requests.
- Accessibility and motion: the spinner has `aria-hidden="true"` and no text; the injected stylesheet contains the `prefers-reduced-motion: reduce` rule that removes the animation (string assertion, since jsdom does not evaluate media queries).
- Translation-only mode: the original text stays visible (not hidden by the stylesheet's selector) while the spinner shows.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual checks after merge: in real Chrome, a slow model on a long page shows spinners as paragraphs scroll in; check the look on a light and a dark site and with reduced motion turned on in the OS; reload a fully cached page, toggle, and confirm no spinner appears.

## Out of Scope

- Page-wide or floating progress, counters, progress bars, a "Translating…" label, popup changes, and a setting to turn the spinner off (Brief Out of scope).
- Any change to batching, concurrency, timeouts, caching, or when paragraphs are sent.
