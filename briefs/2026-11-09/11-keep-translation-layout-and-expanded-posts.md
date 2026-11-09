# Keep the original layout in translations and translate expanded X posts

## Goal

A translation reads like its original: it keeps the original's line breaks and blank lines instead of running everything into one block, and in bilingual mode a blank line separates body paragraphs from their translations. On X, the "Show more" link stays untranslated, and after the reader expands a long post with it, the translation covers the whole expanded post, not just the truncated part.

## Why

On X, a multi-paragraph post (a headline, a blank line, then a quote) comes back as one dense block glued directly under the original. That is hard to read and hard to match against the source. Expanding a long post with "Show more" leaves the old translation of only the truncated text next to the full original, so the reader sees an incomplete translation that looks complete. The "Show more" link itself also gets a translation ("顯示更多") stacked under it, which adds noise and enlarges a control that is not content.

## Scope

- **Layout follows the original, on every site.** A translation keeps the line breaks and blank lines of its original paragraph, in the same places. A line break is a `<br>` or a newline the page actually displays as a line break, such as the newlines inside an X post. A newline that the page collapses into a space, such as one in ordinary HTML source formatting, is not a line break.
- The translation request asks the model to keep those line breaks. When the returned translation has a different number of lines, it is shown as returned; there is no retry and no error.
- The source text sent for translation now carries line breaks, so a cached paragraph whose source contains line breaks is translated afresh once. This is expected.
- The translation stays one block after the whole original paragraph: original first, then the translation. Lines are not interleaved.
- **Blank line in bilingual mode, on every site.** In bilingual mode, a translation of a `p`, `div`, `blockquote`, or `figcaption` paragraph starts one blank line, about one line height, below its original. Translations of `li`, `td`, `th`, `dt`, `dd`, and `h1`–`h6` keep their current spacing. Translation-only mode adds no blank line.
- **"Show more" is never translated on X.** On X and Twitter hosts, the post's "Show more" link (`[data-testid="tweet-text-show-more-link"]`) is never collected by page translation and never translated by hover.
- **Expanded X posts are translated in full.** On X and Twitter hosts, when post text (`[data-testid="tweetText"]`) that currently shows a translation changes, for example after "Show more" expands it, the old translation is removed at once. The full new text is then translated. This applies whether the translation came from page translation (toggle or an `always` rule) or from hover.
- While the new translation is pending, the usual pending spinner rules apply: a spinner appears if no result arrives within 300 ms. Errors and Retry behave as for any other paragraph.
- `docs/behavior.md` states every rule above in the sections it touches, such as Paragraphs, Site content, Insertion and restore, Hover translation, and Dynamic content.

## Out of scope

- Re-translating changed text on sites other than X. Live-updating text such as clocks, counters, and prices would re-translate endlessly and burn OpenRouter credit.
- Interleaving line by line or paragraph by paragraph, or splitting one paragraph's original into several translated pieces.
- Enforcing a matching line count, such as retrying, padding, or splitting the model's output.
- New settings or options for spacing, layout, or re-translation.
- Excluding other X interface controls beyond "Show more", or changing which X content is collected otherwise.
- Clearing or migrating existing cache entries.
- Changing the translation styles (`grey`, `dashedUnderline`) or display modes beyond the blank-line rule above.

## Acceptance

1. A paragraph whose original contains `<br>` line breaks gets a translation request that carries those breaks, and its inserted translation shows the line breaks the model returned, in place, without collapsing them into spaces.
2. Post text on X whose displayed newlines split it into lines and blank lines (as in a `white-space: pre-wrap` context) sends those newlines in the source text, and the inserted translation shows the returned line breaks and blank lines.
3. A paragraph in ordinary markup whose HTML source contains newlines that the page collapses into spaces sends no line breaks for them.
4. The translation prompt instructs the model to keep the source's line breaks. A returned translation with a different line count is inserted as returned, with no retry and no error.
5. In bilingual mode, the translation of a `p`, `div`, `blockquote`, or `figcaption` paragraph sits one blank line (about one line height) below the original text. The translation of an `li`, `td`, `th`, `dt`, `dd`, or `h1`–`h6` paragraph has no added gap.
6. In translation-only mode, no translation has the added blank-line gap.
7. On X and Twitter hosts, page translation never collects or sends `[data-testid="tweet-text-show-more-link"]`, and hover over it translates nothing.
8. On X and Twitter hosts, when page-translated post text changes (for example, "Show more" expands it), the old translation is removed immediately and one request is sent with the full new text, whose translation then replaces it.
9. Criterion 8 also holds for post text whose translation came from hover while the page as a whole is not translated.
10. During such a re-translation, a spinner appears if the result takes longer than 300 ms, and a failure shows the usual inline error with Retry.
11. On a site other than X, when the text of an already translated paragraph changes, no new translation request is sent.
12. Restore removes every translation, spinner, and error, including those from re-translations, and leaves the original markup unchanged.
13. `docs/behavior.md` describes the line-break, blank-line, "Show more" exclusion, and X re-translation rules.
14. On x.com, a multi-paragraph post translates with its paragraph breaks preserved and a blank line before the translation. "Show more" shows no translation, and pressing it replaces the translation with one of the full expanded post. (manual)
