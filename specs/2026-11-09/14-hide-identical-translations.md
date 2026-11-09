Status: ready_for_planning
# Hide identical translations

Brief: `briefs/2026-11-09/08-translate-only-post-text-on-x.md`

## Problem Statement

When the model returns a paragraph unchanged (a person's name, a brand, a product name), the page shows the same text twice: the original and an identical "translation" under it. That is noise on every site and makes a translated page harder to read than the original.

## Solution

When a returned translation equals its original after trimming and collapsing whitespace, nothing is inserted. The paragraph counts as handled: it shows no inline error, it is not sent again in the same run, and in translation-only mode its original stays visible. The check is exact: a translation that differs only in case or punctuation is still shown.

## User Stories

1. As a reader, I want a paragraph the model returns unchanged to show only once, so that names and brands are not printed twice.
2. As a reader in translation-only mode, I want such a paragraph's original to stay visible, so that no text disappears.
3. As a reader, I want no error shown for such a paragraph, so that an unchanged name is not reported as a failure.
4. As a reader, I want such a paragraph not to be sent again while I scroll or hover in the same run, so that it costs no more tokens.
5. As a reader, I want a translation that differs only in case or punctuation still shown, so that real changes are never hidden.
6. As a reader, I want a translation that differs only in surrounding or repeated whitespace treated as identical, so that formatting noise does not decide it.
7. As a reader, I want the rule on every path (toggle, `always`, content added later, hover, Retry), so that it behaves the same everywhere.
8. As a reader, I want a pending spinner for such a paragraph removed when the result arrives, so that nothing is left waiting.
9. As a reader who pressed Retry and then got an unchanged result, I want the error removed, so that the paragraph looks handled.
10. As a reader, I want restore to leave the page byte-for-byte as before, so that the rule leaves no trace.
11. As a maintainer, I want `docs/behavior.md` to describe the rule, so that later work keeps it.

## Implementation Decisions

- **Where**: in the page translator's batch result handling, for each paragraph with a returned translation. Compare the translation with the paragraph's source text (the collected own text, already whitespace-collapsed and trimmed), after collapsing every whitespace run in the translation to one space and trimming. Equality is exact string equality: case and punctuation count as differences.
- **On equal**: remove the paragraph's pending spinner (and cancel its timer) and any inline error it shows; insert no translation span; do not mark the paragraph translated, so translation-only mode leaves its original visible. The paragraph stays in the session's requested set, so neither the page run, hover, nor the viewport sends it again until restore.
- **On different**: unchanged (insert the translation and mark the paragraph translated).
- **Cache**: unchanged; the Translation service still caches the returned text, and a cached identical result is handled the same way.
- **Docs**: `docs/behavior.md` records the rule under Insertion and restore (or a short "Identical translations" subsection beside it), and Display modes' list of paragraphs that keep their original visible adds "returned unchanged".
- **Docs ripple**: lines the rule makes incomplete are updated to cover a result returned unchanged (spinner or error removed, nothing inserted, never sent again): Pending spinner ("The result removes the spinner before inserting its translation or error."), Retry ("On success the spinner, or the error … is replaced by the translation"), and Hover translation ("hovering a paragraph already translated, pending, or showing an error … sends nothing" and "never re-sends a hover-translated paragraph").

## Testing Decisions

- Good tests drive the page translator through jsdom with the fake `IntersectionObserver` and a `translate` stub that returns chosen texts, and assert the DOM and the calls.
- Identical result: no element with `data-bilingual-web-translation` or `data-bilingual-web-error` is inserted under the paragraph, and the paragraph is not marked translated.
- Whitespace: a translation with leading, trailing, or repeated whitespace equal to the source otherwise is treated as identical.
- Case and punctuation: a translation differing only in case, and one differing only in punctuation, are inserted.
- No resend: scrolling the paragraph out and back in and holding the hover modifier over it send nothing more.
- Translation-only mode: an identical paragraph's original stays visible (not wrapped or hidden).
- Spinner: with fake timers, a slow identical result removes the spinner.
- Retry: a failed paragraph retried and answered with an identical result loses its error and gets no translation.
- Hover: a hover paragraph answered identically inserts nothing.
- Restore: after an identical result, restore leaves `body.innerHTML` as before.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.

## Out of Scope

- Fuzzy "same as original" checks (ignoring case, punctuation, or near-matches) (Brief Out of scope).
- Changing what the cache stores or what is sent.
