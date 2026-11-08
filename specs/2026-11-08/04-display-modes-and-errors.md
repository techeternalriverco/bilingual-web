Status: ready_for_planning
# Display modes, styles, and inline errors

Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`

Depends on:
- `specs/2026-11-08/01-extension-shell-and-settings.md`: the settings module, the messages module, and `docs/behavior.md`.
- `specs/2026-11-08/02-page-translation-toggle.md`: the translation controller's inserted translation elements, the popup, and the translation service's per-batch failures.
- `specs/2026-11-08/03-lazy-dynamic-and-cache.md`: viewport-gated batching that Retry re-enters.

## Problem Statement

Lester sometimes wants to read only the translation, and wants to tell translations apart from the original at a glance. When a request fails (bad key, network error) the affected paragraphs today just stay untranslated, with no sign of what happened and no way to try again.

## Solution

The popup offers bilingual or translation-only mode and three translation styles (none, grey text, dashed underline). The choice applies to the current page immediately and is saved as the default. A paragraph whose translation failed shows an inline error with a Retry control in place of its translation; Retry re-sends only the failed paragraphs.

## User Stories

1. As a reader, I want a translation-only mode that hides the originals and shows translations in their place, so that I can read in one language.
2. As a reader, I want to switch between bilingual and translation-only from the popup, so that I can change on the fly.
3. As a reader, I want a "none" style that looks like normal page text, so that translations blend in.
4. As a reader, I want a grey-text style, so that translations are visibly secondary.
5. As a reader, I want a dashed-underline style, so that translations stand out without changing colour.
6. As a reader, I want to pick the style from the popup, so that I can see the effect at once.
7. As a reader, I want mode and style changes to apply to the current page without retranslating, so that switching is instant and free.
8. As a reader, I want my mode and style remembered, so that the next page looks the same.
9. As a reader, I want restoring the page to bring originals back even in translation-only mode, so that restore always means the original page.
10. As a user with an invalid key, I want the affected paragraphs to show an inline error, so that I know translation failed and why.
11. As a user after a network error, I want a Retry control on each failed paragraph, so that I can try again.
12. As a user, I want Retry to re-send only the failed paragraphs, so that I don't pay for the ones that worked.
13. As a user, I want the error to say briefly what went wrong (invalid key, rate limit, network), so that I know whether retrying will help.

## Implementation Decisions

- Settings module gains `displayMode` (`bilingual` | `translationOnly`, default `bilingual`) and `translationStyle` (`none` | `grey` | `dashedUnderline`, default `none`).
- Popup gains a mode control and a style control, written to settings. The content script subscribes to settings changes and restyles the current page live.
- Rendering: mode and style are expressed as extension-owned attributes on the document root plus a small injected stylesheet scoped to extension-owned selectors. Translation-only hides the paragraph's original child nodes, not the paragraph itself (its appended translation stays visible): the controller sets an extension-owned `data-` attribute on the paragraph, and the scoped stylesheet hides its original text. Bare text nodes are wrapped in an extension-owned inline span only while in translation-only mode, and unwrapped on switching back or restore. Restore removes the whole attribute (never leaves `class=""` or an empty attribute), any wrappers, the stylesheet, and the translations, so the original markup is byte-for-byte unchanged.
- Grey style uses a mid-grey colour; dashed underline uses a dashed `text-decoration`; none adds no visual change beyond layout.
- Errors: the translation service reports a typed failure per batch (`invalidKey` for 401/403, `insufficientCredits` for 402, `rateLimited` for 429, `http` for any other non-2xx status, `network` for fetch failures and for requests exceeding a 60 s timeout, `badResponse` for malformed output). The controller renders, in place of each affected translation, an inline error element with a message and a Retry button. Strings, in the messages module: invalidKey "Invalid OpenRouter API key.", insufficientCredits "OpenRouter credits exhausted.", rateLimited "Rate limited by OpenRouter.", http "OpenRouter error (HTTP <status>).", network "Network error.", badResponse "Unexpected response from the model.", button "Retry".
- Retry: re-sends only the paragraph whose Retry was pressed, through the batcher (paragraphs retried within the 100 ms debounce share a request); the error element is replaced by the translation on success or by a fresh error on failure.

## Testing Decisions

- Good tests assert visible DOM outcomes through jsdom: which elements are hidden, which extension attributes and styles apply, and what Retry sends.
- Display: translation-only hides originals and shows translations; switching back to bilingual shows both; each style yields a distinct computed style or attribute on translations; restore leaves the original DOM unchanged in both modes.
- Errors: with `fetch` stubbed to 401 and to a rejected promise, the affected paragraphs show an inline error with Retry; Retry re-sends exactly that paragraph; success replaces the error.
- Popup: mode and style controls write to settings.
- Restore after translation-only mode leaves the original `innerHTML` byte-for-byte unchanged.
- `docs/behavior.md` gains: display modes, the three styles, error types, and Retry semantics.
- Prior art: controller tests from the earlier Specs.
- Manual checks after merge: on a live page, look at all three styles and both modes; enter an invalid key, translate, see inline errors, fix the key, press Retry.

## Out of Scope

- More than three styles and per-site styles (Brief Out of scope).
- Hover translation and site rules: `specs/2026-11-08/05-hover-and-site-rules.md`.
