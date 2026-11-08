Status: ready_for_planning
# Lazy, dynamic, and cached translation

Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`

Depends on:
- `specs/2026-11-08/02-page-translation-toggle.md`: the paragraph collector, translation controller, batcher, and background translation service.

## Problem Statement

Translating every paragraph on a long page at once wastes money on text Lester never scrolls to, misses content that loads later on infinite-scroll pages and SPAs, and pays again for paragraphs he already translated before a reload.

## Solution

Once a page is in the translated state, a paragraph is only sent when it enters the viewport. Content added later (infinite scroll, SPA navigation) is collected and translated on the same terms. Every translation is cached locally by text, model, and target language; the cache survives reloads, so repeated paragraphs are served from it without a new OpenRouter request.

## User Stories

1. As a user paying per token, I want paragraphs below the fold not sent until I scroll to them, so that I only pay for what I read.
2. As a reader, I want paragraphs to translate as I scroll them into view, so that the page keeps up with me.
3. As a reader on an infinite-scroll page, I want newly loaded items translated as they come into view, so that I keep reading bilingually.
4. As a reader of a single-page app, I want content shown after in-app navigation translated, so that I don't toggle again on every view.
5. As a reader, I want dynamic content to follow the same exclusions and target-language skip, so that inputs and code stay untouched.
6. As a reader, I want restoring the page to stop picking up new content, so that restore really means off.
7. As a user, I want a paragraph I've translated before to come from a local cache after a reload, so that I don't pay twice.
8. As a user, I want the cache keyed by text, model, and target language, so that switching model or language gets fresh translations.
9. As a reader, I want cached paragraphs to show instantly, so that revisited pages feel fast.
10. As a user, I want paragraphs that become visible together still batched, so that lazy loading doesn't mean one request per paragraph.

## Implementation Decisions

- Viewport gating: the translation controller registers each collected paragraph with an `IntersectionObserver` (`rootMargin: 200px 0px`, so text just below the fold is ready on arrival). Only intersecting paragraphs enter the batcher. The batcher flushes on a 100 ms debounce or when a batch reaches its limits, so paragraphs entering together share a request.
- Dynamic content: a `MutationObserver` on the document body, active only while the page is in the translated state, collects new paragraphs from added subtrees through the same paragraph collector and registers them with the viewport observer. Mutations inside the extension's own inserted nodes are ignored. Restore disconnects both observers.
- Cache: owned by the background translation service, in IndexedDB at the extension origin (so it survives reloads and does not touch the host page's storage). Key: hash of source text + model + target language. Lookup happens before batching requests; only cache misses go to OpenRouter. Successful translations are written after each batch. No eviction in v1; it is an internal store with no UI.
- `docs/behavior.md` gains: viewport gating (root margin, debounce), dynamic-content pickup, and the cache key and location.

## Testing Decisions

- Good tests drive the content script through jsdom with a controllable fake `IntersectionObserver` and assert which paragraphs reach the translation service.
- Viewport gating: paragraphs not reported intersecting are never sent; reporting them intersecting sends them, batched.
- Dynamic content: appending nodes after translation starts registers them; they are sent once reported intersecting; nodes appended after restore are ignored; the extension's own nodes do not retrigger.
- Cache: with `fake-indexeddb`, a second translation of the same text, model, and target language makes no `fetch` call; a different model or target language does.
- Ripple: Spec 02's controller and toggle tests assume every paragraph is sent at once; this Spec updates them to drive the fake `IntersectionObserver` (jsdom has none).
- Prior art: controller and service tests from `specs/2026-11-08/02-page-translation-toggle.md`.
- Manual checks after merge: on a live infinite-scroll site, confirm new items translate on scroll; reload a translated page, translate again, and see in DevTools that repeated paragraphs send no OpenRouter request.

## Out of Scope

- Display modes, styles, and inline errors: `specs/2026-11-08/04-display-modes-and-errors.md`.
- Hover translation and site rules: `specs/2026-11-08/05-hover-and-site-rules.md`.
- Cache management UI or eviction.
