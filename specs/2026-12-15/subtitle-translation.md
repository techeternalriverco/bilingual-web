Status: ready_for_planning
# Subtitle translation

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/5`

## Problem Statement

The background translation service currently uses a single prompt and cache namespace tailored for webpage paragraphs, instructing the model to preserve `<aN>` link markers, `<eN/>` emoji markers, and multi-line prose formatting. Reusing that webpage prompt and cache for YouTube video subtitles wastes prompt tokens, produces overly formal written phrasing instead of concise spoken captions, and risks cache collisions between webpage paragraphs and subtitle cues that happen to share identical source text.

## Solution

Add a dedicated `subtitle` translation mode with an isolated IndexedDB cache namespace to the background translation service while keeping existing webpage (`page`) translation requests, prompts, cache keys, and output handling completely unchanged. Subtitle requests accept the video title, subtitle cues, and optional preceding context lines (context only, never translated or returned), send a dedicated spoken-caption system prompt without webpage marker rules, partition cache keys by translation mode, share the existing background API key gate, 4-request concurrency limiter, and typed failure contract, and document the new rules in `docs/behavior.md`.

## User Stories

1. As a downstream YouTube subtitle feature, I want to send background translation requests with `kind: 'subtitle'`, a video title, subtitle cues, and optional preceding context lines, so that spoken captions translate naturally and concisely with consistent terminology and pronouns without returning or translating the title or preceding context.
2. As an extension user reading both webpages and YouTube subtitles, I want `page` and `subtitle` translations to use isolated IndexedDB cache keys, so that identical source strings never cross-hit across modes while repeated subtitle cues for the same model and target language hit the cache with zero OpenRouter requests.
3. As an extension user translating webpages, I want existing `page` mode requests (with `kind` omitted or set to `'page'`) to preserve their exact existing prompt, cache keys, and output handling, so that webpage translation behavior and existing cached entries remain unaffected.
4. As an extension user, I want subtitle translation requests to stay strictly behind the trusted background API key gate, share the 4-request concurrency limiter, and report the same typed failures without caching failed batches, so that security, rate limiting, and error handling remain consistent across modes.
5. As a maintainer, I want `docs/behavior.md` to document the subtitle translation mode, subtitle prompt rules, and cache key isolation, so that lasting product rules stay accurate alongside the implementation.

## Implementation Decisions

- **Background translation request contract.**
  - Extend the background translation request contract with an optional translation mode field `kind?: 'page' | 'subtitle'`. Omitting `kind` defaults to `'page'`, keeping all existing webpage callers backward-compatible.
  - Keep `title: string` (page title in `page` mode, video title in `subtitle` mode) and `paragraphs: { id: string; text: string }[]` (ordered items to translate: webpage paragraphs in `page` mode, subtitle cues in `subtitle` mode).
  - Support optional `context?: string[]` on `subtitle` requests carrying preceding subtitle lines for terminology and pronoun consistency. Context lines are strictly context only: they are never translated, never included in the returned `Record<string, string>` response map, and never written to or used to key the translation cache.
  - When `context` is omitted or contains no non-empty lines, omit any preceding-context section from the subtitle prompt. If `context` is ever supplied on a `page` request at runtime, ignore it so `page` prompts remain unchanged.
  - Runtime messaging (`translateBatch`) forwards the full request—including `kind` and optional `context`—from content scripts to the background translation service and returns either the translated map or a typed failure, without ever exposing `apiKey` to content scripts.

- **Subtitle translation prompt contract.**
  - When `kind === 'subtitle'`, build a dedicated subtitle system prompt instead of the webpage prompt:
    - Name the target language using the same display format as `page` mode (`<Language Name> (<code>)` for known target languages, or `<code>` otherwise) and instruct the model to detect the source language itself.
    - Instruct the model to translate spoken video captions naturally and concisely for on-screen readability.
    - Instruct the model to preserve consistent terminology and pronouns using the provided video title and, when non-empty preceding context lines are present, those preceding context lines—both explicitly marked as context only (do not translate or return them).
    - Omit all webpage-specific rules: include no `<aN>` / `</aN>` link marker rules, no `<eN/>` emoji marker rules, no `@mention`/`#hashtag`/`$cashtag`/URL link-marker rules, and no webpage multi-line paragraph `\n`/blank-line preservation rule.
    - When `targetLanguage` is `'zh-TW'`, include the Taiwan Traditional Chinese instruction (Taiwan vocabulary and Taiwan punctuation, including full-width marks such as `，。「」`). For all other target languages, omit the Taiwan instruction.
    - Send uncached subtitle cues in the user message as the same numbered JSON array `[{"n": 1, "text": "..."}, ...]` and require a strict 1:1 JSON array of strings in the same order with exact matching length.
  - Parse subtitle replies with the same strict validation as `page` mode: accept a Markdown code fence around the JSON array, and reject non-JSON bodies, missing message content, non-array payloads, non-string elements, or mismatched array lengths as a `badResponse` typed failure.

- **Page mode preservation invariant.**
  - Requests with `kind` omitted or `kind: 'page'` must keep the exact existing webpage system prompt, user message payload, IndexedDB cache key derivation, and reply handling with zero behavioral changes.

- **Mode-isolated IndexedDB translation cache contract.**
  - Keep storing cached translations in the existing IndexedDB database `bilingual-web` and object store `translations`.
  - Partition cache keys by translation mode so identical source text for the same `model` and `targetLanguage` produces distinct keys in `page` mode versus `subtitle` mode and never cross-hits:
    - For `page` mode (`kind` omitted or `'page'`), preserve the exact existing SHA-256 key derived from source text, model, and target language so existing cached webpage entries remain valid without migration.
    - For `subtitle` mode (`kind === 'subtitle'`), derive a distinct deterministic SHA-256 key scoped to the `subtitle` mode alongside source text, model, and target language.
  - Exclude `title` and `context` from the `subtitle` cache key: repeated `subtitle` cues with the same source text, `model`, and `targetLanguage` hit the cache with zero OpenRouter requests and consume no concurrency slot even when the video title or preceding context differs.
  - For a `subtitle` batch with partial cache hits, send only the uncached cues to OpenRouter (still passing the batch's video `title` and non-empty `context` lines in the subtitle prompt), merge cached and newly translated results by item `id`, and cache the newly translated entries.
  - Switching `model` or `targetLanguage` misses the cache and requests fresh translations.
  - A failed `subtitle` batch writes nothing to the cache.
  - Cache read/write failures degrade identically to `page` mode: a read failure counts as all misses, a write failure is ignored, and a failed or closed database connection reopens on next use.

- **Security, concurrency, and typed failure invariants.**
  - `apiKey` remains strictly inside trusted background contexts (`chrome.storage.local` restricted to `TRUSTED_CONTEXTS`); neither content scripts nor `translateBatch` responses ever receive `apiKey`.
  - A missing or whitespace-only `apiKey` rejects `subtitle` requests immediately with `{ type: 'invalidKey' }` and sends zero OpenRouter requests.
  - `page` and `subtitle` requests share the single background 4-request concurrency limiter (`MAX_CONCURRENT_REQUESTS = 4`); queued batches start as earlier ones settle, fully cached batches take no slot, and failed batches free their slot.
  - Preserve all existing typed failure classifications for `subtitle` requests: `invalidKey` (no key, HTTP 401 or 403), `insufficientCredits` (HTTP 402), `rateLimited` (HTTP 429), `http` (other non-2xx statuses with `status`), `network` (fetch rejection, 60 s abort timeout, or missing/unrecognized runtime reply), and `badResponse` (missing content, non-JSON, non-string-array, or wrong item count).

- **Product rules documentation (`docs/behavior.md`).**
  - Update `docs/behavior.md` to document:
    - The optional `page` (default) and `subtitle` background translation modes, optional context-only preceding lines on `subtitle` requests, and shared background API key gate, 4-request concurrency limiter, and typed failure handling.
    - The dedicated subtitle prompt rules (natural, concise spoken captions for on-screen readability; consistent terminology and pronouns using video title and preceding context as context only; Taiwan Traditional Chinese rules for `zh-TW`; omission of `<aN>`/`<eN/>` webpage marker rules and webpage line-break rules; numbered JSON array input and strict 1:1 JSON string array output).
    - Cache key isolation between `page` (unchanged key) and `subtitle` (mode-partitioned key), including cache reuse across repeated `subtitle` cues for the same model and target language without cross-hitting `page` entries.

## Testing Decisions

- Test external behavior only (request/reply contracts, prompt contents sent to OpenRouter, IndexedDB cache hit/miss and cross-mode isolation behavior, concurrency limiting, typed failures, and runtime message forwarding), never internal helper structure or private cache-key encoding details beyond the backward-compatibility requirement for `page` mode.
- Verify that:
  - A `subtitle` request builds the subtitle system prompt containing the target language (including Taiwan vocabulary and punctuation rules for `zh-TW`, and omitting Taiwan rules for other target languages), video title, and non-empty preceding context lines, omits `<aN>` and `<eN/>` marker instructions, validates exact 1:1 JSON string array replies (including Markdown-fenced JSON), and rejects malformed responses and HTTP/network/key failures with the expected typed failures without caching failed batches.
  - Identical source text translated in `page` mode and `subtitle` mode produces distinct cache keys, never cross-hits across modes, hits cache with zero OpenRouter requests on repeated `subtitle` requests for the same model and target language (including across different context/title and mixed partial-hit batches), and misses when model or target language changes.
  - Existing `page` mode requests (with `kind` omitted or `'page'`) keep their exact existing prompt, cache key/behavior, and output handling.
  - `page` and `subtitle` requests share the 4-request concurrency limit and forward through runtime messaging without exposing `apiKey`.
  - `docs/behavior.md` accurately documents the subtitle translation mode, prompt behavior, and cache isolation rules, and `pnpm verify` (`lint`, `compile`, `test`, `check:zip`) passes with exit code 0.
- Prior art: existing translation service and runtime messaging Vitest suites using `fake-indexeddb`, stubbed `fetch`, and `wxt/testing/fake-browser`.
- No new end-to-end tests are planned (none were requested in the issue).
- Manual checks after merge: none. All delivery checks are automated or verified locally in an isolated checkout.

## Out of Scope

- Changes to existing webpage (`page` mode) translation prompts, cache keys, or DOM insertion behavior.
- YouTube player button, subtitle overlay rendering, and lookahead scheduling (covered by the next issue in this chain).
- Adding new OpenRouter settings or UI controls in the popup or options page.
