Status: completed
# 03: Serve repeated paragraphs from a cache that survives reloads

**What to build:** The background Translation service keeps every successful translation in IndexedDB at the extension origin, so it survives page reloads and browser restarts and never touches the host page's storage. The key is a hash of the source text + model + target language. For each batch, the service looks up every paragraph first; cached paragraphs return immediately and only the misses are sent to OpenRouter (a batch that is fully cached sends no request and takes no concurrency slot). Translations from a successful request are written to the cache after that batch; a failed batch writes nothing. Switching model or target language gets fresh translations. No eviction and no UI in v1.

**Source:** `specs/2026-11-08/03-lazy-dynamic-and-cache.md` (User Stories 7, 8, 9; Implementation Decisions: Cache, `docs/behavior.md`; Testing Decisions: Cache, `fake-indexeddb`). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 11).

**Blocked by:** None (can start immediately).

- [x] `fake-indexeddb` is added as a dev dependency and used by the cache tests.
- [x] A second translation of the same text with the same model and target language makes no `fetch` call and returns the cached translation, including from a new Translation service instance (simulating a reload / service worker restart) over the same IndexedDB.
- [x] A different model, or a different target language, for the same text makes a new `fetch` call.
- [x] A batch mixing cached and uncached paragraphs sends only the uncached ones to OpenRouter (the prompt's numbered array contains only the misses) and returns translations for every paragraph id.
- [x] A failed batch writes nothing to the cache; the key gate still sends no request without a key.
- [x] Existing Translation service tests (prompt, concurrency limit, failed batch) still pass with the cache in place.
- [x] `docs/behavior.md` records the cache: owned by the background service, IndexedDB at the extension origin, key = hash of source text + model + target language, looked up before the OpenRouter request, written after a successful batch, no eviction.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — cache tests (repeat hit across service instances, model and target-language misses, mixed batch sends only misses, failed batch not cached) pass, plus all existing tests.
- `grep -q 'IndexedDB' docs/behavior.md` — behavior doc records the cache.
- `pnpm check:zip` — the build and zip still succeed with the cache in the background bundle.
- Manual (after merge, recorded as untested if not run): reload a translated page, translate again, and confirm in the service worker's DevTools Network panel that repeated paragraphs send no OpenRouter request.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 11 files, 145 tests passed (20 consecutive runs stable), including the new cache tests in `utils/translation-service.test.ts` (repeat hit across service instances over the same IndexedDB, model and target-language misses, mixed batch sends only misses, failed batch not cached) and the existing prompt, concurrency, failed-batch, and key-gate tests. The concurrency tests now let the first batch reach `fetch` before queueing the rest, because cache-key hashing finishes in no fixed order.
- `grep` behavior doc check — passed.
- `pnpm check:zip` — passed (valid Manifest V3 zip, 88.75 kB).
- Manual service-worker Network check — not run (no browser in this run); recorded as untested.
