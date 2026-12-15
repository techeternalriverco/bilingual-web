Status: in_progress
# 02: Isolate subtitle cache keys in IndexedDB

**What to build:** Partition IndexedDB translation cache keys by translation mode so `page` requests (with `kind` omitted or `'page'`) keep their exact existing cache keys while `subtitle` requests use a distinct mode-scoped cache namespace that never cross-hits `page` entries, hits cache with zero OpenRouter requests on repeated subtitle cues for the same model and target language (including across different titles, preceding context, and partial-hit batches), shares the 4-request concurrency limiter across `page` and `subtitle` batches, refuses to cache failed subtitle batches, and documents the cache key isolation rules in `docs/behavior.md`.

**Source:** `specs/2026-12-15/subtitle-translation.md` (`https://github.com/techeternalriverco/bilingual-web/issues/5`)

**Covers:** #2, #3, #4, #5

**Blocked by:** 01

- [x] `page` mode requests (both when `kind` is omitted and when `kind: 'page'`) compute the exact existing SHA-256 cache key from source text, model, and target language and reuse existing `page` cache entries with zero behavioral changes.
- [x] Translating identical source text for the same model and target language in `page` mode and `subtitle` mode produces distinct cache keys and never cross-hits in either direction (`page` does not serve `subtitle`, and `subtitle` does not serve `page`).
- [x] Repeated `subtitle` cues for the same model and target language hit the IndexedDB cache with zero OpenRouter requests and take no concurrency slot, even when the video `title` or preceding `context` lines differ; switching `model` or `targetLanguage` misses the cache and requests a fresh translation.
- [x] A `subtitle` batch with partial cache hits sends only the uncached cues to OpenRouter (still supplying the batch's video `title` and non-empty `context` lines in the subtitle prompt), returns both cached and newly translated cues keyed by item `id`, and stores the newly translated cues in the `subtitle` namespace.
- [x] A failed `subtitle` batch writes nothing to the cache, and IndexedDB read/write failures degrade gracefully for `subtitle` batches (read failure counts as all misses; write failure is ignored; failed or closed connections reopen on next use).
- [x] `page` and `subtitle` batches share the single background 4-request concurrency limiter (`MAX_CONCURRENT_REQUESTS = 4`), queueing excess requests until earlier ones settle and freeing slots when a batch fails.
- [x] `docs/behavior.md` documents cache key partitioning between `page` (unchanged SHA-256 key) and `subtitle` (mode-partitioned key), cross-mode isolation, subtitle cache reuse across repeated cues for the same model and target language, and shared 4-request concurrency limiting.

**Validation:** Run `pnpm test utils/translation-service.test.ts` to verify `page` cache key compatibility, `page`/`subtitle` cache key distinctness and zero cross-hits, repeated and partial-hit subtitle cache reuse, failure non-caching, cache recovery, and shared 4-request concurrency limiting; run `pnpm compile` to verify TypeScript types; run `pnpm lint` to verify Biome formatting and lint rules.

**Validation results:** `pnpm test utils/translation-service.test.ts` passed (71 tests), including legacy key reuse, both cache isolation directions, partial hits, database recovery and mixed-mode concurrency. `pnpm compile` and `pnpm lint` passed.
