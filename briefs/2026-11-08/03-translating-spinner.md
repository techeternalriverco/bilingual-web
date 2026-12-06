# Show a spinner while a paragraph is being translated

## Goal

While a paragraph waits for its translation, a small spinner appears where the translation will show up, so the user can see that translation is under way. The spinner gives way to the translation, or to the inline error, as soon as the result arrives.

## Why

Translation runs paragraph by paragraph as text scrolls into view, and a request to OpenRouter can take several seconds. Today nothing changes on the page while that happens, so the user cannot tell whether translation is working, slow, or did nothing at all, and may press the toggle again or give up. A visible sign on the paragraph itself answers that without adding noise elsewhere on the page.

## Scope

- A paragraph that has entered the translation queue and still has no translation or error after 300 ms shows a spinner where its translation will appear. A result that arrives within 300 ms shows no spinner, so cached translations do not flash.
- The spinner disappears when the paragraph's translation or inline error is shown, and when the page is restored.
- It applies to every translation path: the page toggle, an `always` site rule, content added later, hover translation, and Retry.
- Look: a small CSS-only ring about the height of the text, in the paragraph's own text colour at reduced opacity, so it suits any site. With `prefers-reduced-motion` it shows a static "…" instead of spinning. It is hidden from screen readers.
- In translation-only mode the original stays visible while the spinner shows, as it does for any pending paragraph today.
- `docs/behavior.md` records the spinner rules.

## Out of scope

- A page-wide or floating progress indicator, a counter, or a progress bar.
- Changing the popup's button or adding a translating state to it.
- A "Translating…" text label.
- Any change to batching, concurrency, timeouts, caching, or when paragraphs are sent.
- A setting to turn the spinner off.

## Acceptance

1. A paragraph whose translation takes longer than 300 ms shows a spinner at the position where its translation then appears.
2. A paragraph whose translation arrives within 300 ms, for example from the cache, never shows a spinner.
3. The spinner is removed when the translation is inserted and when an inline error is shown in its place; Retry shows it again while the retried request is pending past 300 ms.
4. Hover translation of a paragraph shows the same spinner under the same rules.
5. Restoring the page removes every spinner, and the page is byte-for-byte as before, as `docs/behavior.md` requires for restore.
6. Spinners are never collected as paragraphs to translate and never trigger the dynamic-content observer into new requests.
7. The spinner is hidden from assistive technology, and with `prefers-reduced-motion: reduce` it does not animate.
8. In translation-only mode the original text stays visible while its spinner shows.
9. `docs/behavior.md` describes these rules, and the existing test suite passes.
10. In a real Chrome with the unpacked build, a slow page shows spinners on paragraphs as they scroll into view, and they look unobtrusive on both light and dark sites. (manual)
