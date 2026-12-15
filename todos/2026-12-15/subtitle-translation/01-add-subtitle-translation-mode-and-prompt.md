Status: in_progress
# 01: Add subtitle translation mode and prompt

**What to build:** Extend the background translation request contract and runtime messaging to support an optional `kind` mode (`'page'` by default, or `'subtitle'`) and optional preceding `context` lines for `subtitle` requests, build a dedicated spoken-caption system prompt for `subtitle` batches without webpage marker rules, preserve exact existing `page` mode prompts and output handling, enforce the shared background API key gate and typed failure contract for subtitle batches without exposing `apiKey`, and document the subtitle translation mode and prompt rules in `docs/behavior.md`.

**Source:** `specs/2026-12-15/subtitle-translation.md` (`https://github.com/techeternalriverco/bilingual-web/issues/5`)

**Covers:** #1, #3, #4, #5

**Blocked by:** None (can start immediately)

- [x] Background translation requests accept optional `kind?: 'page' | 'subtitle'` (defaulting to `'page'` when omitted) and optional `context?: string[]` for `subtitle` requests, preserving full backward compatibility for existing callers that pass only `title` and `paragraphs`.
- [x] A `subtitle` request sends a dedicated subtitle system prompt containing the target language (using the existing `<Name> (<code>)` format, with Taiwan vocabulary and Taiwan punctuation rules for `zh-TW` and no Taiwan rule for other target languages), instructions to translate spoken video captions naturally and concisely for on-screen readability while keeping consistent terminology and pronouns, the video `title` as context only, and any non-empty preceding `context` lines as context only (omitting the preceding-context section when `context` is omitted or has no non-empty lines).
- [x] The subtitle system prompt omits webpage `<aN>` / `</aN>` link marker rules, `<eN/>` emoji marker rules, `@mention`/`#hashtag`/`$cashtag`/URL link-marker rules, and webpage multi-line paragraph `\n`/blank-line preservation rules.
- [x] Subtitle batches send uncached cues in the user message as the numbered JSON array `[{"n": 1, "text": "..."}, ...]` without translating or returning `title` or `context`, accept a Markdown-fenced JSON string array reply, and strictly validate 1:1 string array output matching input order and length.
- [x] Subtitle requests enforce the background API key gate (rejecting missing or whitespace-only `apiKey` as `invalidKey` with zero OpenRouter requests), preserve all typed failures (`invalidKey`, `insufficientCredits`, `rateLimited`, `http`, `network`, `badResponse`) without caching failed batches, and forward `kind` and `context` through `translateBatch` runtime messaging without ever exposing `apiKey` to content scripts.
- [x] Existing `page` mode requests (with `kind` omitted or `kind: 'page'`, ignoring any runtime `context`) keep their exact existing webpage system prompt, user message format, and output handling.
- [x] `docs/behavior.md` documents the `page` (default) and `subtitle` translation modes, optional context-only preceding lines, shared API key gate and typed failure handling, and the dedicated subtitle prompt rules.

**Validation:** Run `pnpm test utils/translation-service.test.ts utils/messaging.test.ts utils/background.test.ts` to verify subtitle prompt construction, `page` mode prompt/output regression, typed failures, and runtime messaging forwarding; run `pnpm compile` to verify TypeScript types across all callers; run `pnpm lint` to verify Biome formatting and lint rules.

**Validation results:** `pnpm test utils/translation-service.test.ts utils/messaging.test.ts utils/background.test.ts` passed (123 tests). `pnpm compile` and `pnpm lint` passed. The background runtime test verified context forwarding and cue-only results; page regression tests compared the exact messages.
