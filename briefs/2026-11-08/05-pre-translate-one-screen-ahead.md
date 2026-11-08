# Pre-translate one screen ahead

## Goal

When the user scrolls down a translated page, the next paragraphs are usually already translated by the time they reach the screen. Translation runs ahead by one full screen height below what is visible.

## Why

Translation only requests paragraphs within 200 px of the visible area, which is about one or two paragraphs. A request to OpenRouter can take several seconds, so while reading at a normal pace the user often reaches text whose translation has not arrived yet and has to wait. Reading ahead by a screen gives requests time to finish first. It costs some extra translation of text the user may never scroll to, which Lester accepts.

## Scope

- Paragraphs up to one viewport height below the visible area are requested before they scroll into view.
- Above the visible area the read-ahead stays at 200 px, as today.
- The read-ahead follows the viewport's current height, so a taller window reads further ahead.
- Every other translation rule is unchanged: each paragraph is still sent at most once per translation run, and batching, concurrency, the cache, the target-language skip, and the spinner behave as before.
- `docs/behavior.md` records the new read-ahead.

## Out of scope

- A setting for the read-ahead distance.
- Reading ahead by a count of paragraphs.
- Translating the whole page at once.
- Any change to batch size, concurrency, timeouts, or the cache.

## Acceptance

1. A paragraph that sits less than one viewport height below the visible area is requested without being scrolled into view.
2. A paragraph more than one viewport height below the visible area is not requested until scrolling brings it within that distance.
3. A paragraph more than 200 px above the visible area is not requested until it comes within 200 px.
4. Each paragraph is still sent at most once per translation run, and the existing test suite passes.
5. `docs/behavior.md` describes the read-ahead.
6. In a real Chrome with the unpacked build, scrolling a long article at a normal reading pace rarely shows a paragraph waiting for its translation. (manual)
