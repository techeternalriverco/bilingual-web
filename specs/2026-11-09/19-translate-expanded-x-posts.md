Status: ready_for_planning
# Translate expanded X posts

Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md`

Depends on:
- `specs/2026-11-09/18-keep-line-breaks-in-translations.md`: the own-text form with displayed line breaks, which this Spec compares to detect changed post text and sends as the new source text.

## Problem Statement

On X, the "Show more" link under a long post gets its own translation ("顯示更多") stacked under it, which is noise and enlarges a control. Pressing "Show more" expands the post, but the translation shown is still the one of the truncated text, so the reader sees an incomplete translation that looks complete.

## Solution

On X and Twitter hosts, the "Show more" link (`[data-testid="tweet-text-show-more-link"]`) is never collected by page translation and never translated by hover. When post text (`[data-testid="tweetText"]`) that the extension has already handled changes, for example because "Show more" expanded it, its old translation (and any spinner or error) is removed at once and the full new text is sent as one new request, whose translation replaces it with the usual spinner, error, and Retry behaviour. This works whether the translation came from page translation or hover. Other sites never re-translate changed text.

## User Stories

1. As a reader on X, I want "Show more" left untranslated, so that it stays a small control and not noise.
2. As a reader on X, I want holding the hover modifier over "Show more" to translate nothing, so that hover never adds noise there either.
3. As a reader on X, I want the old translation removed the moment a post expands, so that I never read a truncated translation next to the full post.
4. As a reader on X, I want the full expanded post translated, so that the translation covers everything I can read.
5. As a reader on X, I want the expanded post sent as one request with its full new text, so that it costs one request.
6. As a reader on X, I want this whether I translated the page (toggle or `always`) or only hovered the post, so that both paths stay correct.
7. As a reader on X, I want a spinner if the new translation takes longer than 300 ms, so that I know it is coming.
8. As a reader on X, I want a failed re-translation to show the usual inline error with Retry, so that I can try again.
9. As a reader on X, I want a post that expands while its first translation is still pending to end up with the translation of the full text, not the stale one, so that the result is never incomplete.
10. As a reader on X in translation-only mode, I want the expanded original visible until its new translation arrives, so that no text disappears without a replacement.
11. As a reader on any other site, I want changed text in an already translated paragraph never re-sent, so that clocks, counters, and prices do not burn credit.
12. As a reader, I want restore to remove every translation, spinner, and error, including re-translations, and leave the original markup unchanged, so that restore stays exact.
13. As a maintainer, I want `docs/behavior.md` to describe the "Show more" exclusion and the X re-translation rule, so that later work keeps them.

## Implementation Decisions

- **Site content list**: the built-in X entry gains an excluded selector, `[data-testid="tweet-text-show-more-link"]`, and a flag that changed post text is re-translated. The lookup returns these per host alongside the existing content selector; other sites get none. Still storage-free and not user-editable.
- **Show more exclusion**: on X hosts, the excluded selector is treated like the existing excluded contexts for page collection (initial run and content added later) and for hover targeting: an element inside it is never a paragraph, its text is left out of a surrounding paragraph's own text, and hover over it sends nothing. Other X hover behaviour (non-post paragraphs translatable on demand) is unchanged.
- **Change detection**: lives in the session (shared by page translation and hover), not in the page run, so it also works for hover-only translations while the page shows the original. On X hosts only, a `MutationObserver` on `document.body` with `childList`, `characterData`, and `subtree` is started with the session and disconnected when it ends. For each mutation, the affected paragraphs are those the session has handled (translated, pending, shown an error, returned unchanged, or skipped as target language) that match or sit inside `[data-testid="tweetText"]` and contain the mutation target. For each, its own text is recomputed with the collector under the same rules as collection and hover, including the per-host excluded selector (so a "Show more" link inside post text never makes the text look changed); when it differs from the text the session recorded, that paragraph is re-translated. Mutations caused by the extension's own nodes and wrappers do not change own text, so they never trigger a re-translation. Handled covers every state on purpose: a post whose first result was unchanged or skipped as target language may still need translating once expanded (Brief Goal). The Spec assumes X expands post text in place (same `tweetText` element, children added or replaced); if X instead replaces the element, page translation still collects the new element as added content, and the hover-only case is left to the manual check.
- **Re-translation**: cancel the paragraph's pending timer, remove its translation, spinner, and inline error, and unmark it as translated (the page display gains a per-paragraph unmark that unwraps only that paragraph's translation-only wrappers and removes its translated attribute). Forget the old request id so a stale result for the old text inserts nothing. Each paragraph carries a generation counter in memory: a re-translation bumps it, and a request still awaiting its target-language check sends nothing when its generation is stale, so a change during that check still yields exactly one request. Record the new text and request it again through the normal session path (target-language skip, batcher, cache, 300 ms spinner, inline error with Retry, identical-result rule). One change produces one request with the full new text.
- **Non-X sites**: no observer; text changes after handling are ignored as today.
- **Restore**: unchanged contract; session end disconnects the change observer before removing inserted nodes, and late results of re-translations insert nothing.
- **Docs**: `docs/behavior.md` Site content (Show more exclusion; X re-translation), Hover translation (Show more sends nothing on X; hover translations also re-translate on change), Dynamic content (changed post text on X; no re-translation elsewhere), Insertion and restore (restore covers re-translations), and the "at most once" lines this exception touches: Viewport gating ("Each paragraph is sent at most once per translation run"), Retry ("Paragraphs that already succeeded are never re-sent"), and Hover translation ("A paragraph is sent at most once"), each gaining "except changed post text on X". The `Session` doc comment in the page translator gets the same exception.

## Testing Decisions

- Good tests drive the page translator through jsdom with the fake `IntersectionObserver`, the `x.com` hostname, and a `translate` stub that records requests, and assert DOM and requests only.
- Show more: an X post with a `[data-testid="tweet-text-show-more-link"]` element (inside and next to `tweetText`) sends no text from it on toggle or on content added later; hover over it sends nothing; on a non-X host the same markup is unaffected.
- Page-run re-translation: after a post is translated, changing its text (append text nodes / replace children, as "Show more" does) removes the old translation synchronously after the mutation callback, sends exactly one request with the full new text, and inserts its translation.
- Hover-only re-translation: same as above with the page showing the original.
- Pending: a change while the first request is pending drops the stale result and inserts only the new translation.
- Language check race: a change while the first request's target-language check is still pending yields exactly one request, with the new text.
- Site content lookup: update `utils/site-content.test.ts` so X hosts get the content selector, the Show more excluded selector, and the re-translate flag, and other hosts get none.
- Unchanged or skipped first result: a post first returned unchanged (or skipped as target language) whose text then changes is requested again with the new text.
- Spinner and error: with fake timers, a slow re-translation shows a spinner after 300 ms; a failed one shows the inline error, and Retry sends the new text.
- Translation-only mode: after a change, the expanded original is visible until the new translation is shown, then hidden.
- Non-X: on another host, changing an already translated paragraph's text sends no request.
- Own insertions: translating, showing errors and spinners, and switching display modes on X send no extra requests.
- Restore: after a re-translation, restore leaves `body.innerHTML` as before the first translation and later mutations send nothing.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge: on x.com, "Show more" shows no translation, and pressing it replaces the translation with one of the full expanded post (Brief Acceptance 14, second part).

## Out of Scope

- Re-translating changed text on sites other than X (Brief Out of scope).
- Excluding other X interface controls, or changing what X content is collected otherwise (Brief Out of scope).
- Settings for re-translation (Brief Out of scope).
- Line breaks and the blank line: `specs/2026-11-09/18-keep-line-breaks-in-translations.md`.
