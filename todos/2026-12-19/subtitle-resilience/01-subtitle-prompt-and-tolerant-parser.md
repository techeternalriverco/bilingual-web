Status: in_progress
# 01: Subtitle prompt and tolerant parser

**What to build:** Switch `subtitle` mode (`kind === 'subtitle'`) translation requests to ask for a JSON array of numbered objects `[{"n": number, "text": string}]` matching only the requested cue numbers, parse `subtitle` replies tolerantly across Markdown code fences and surrounding prose (with backward compatibility for exact-length bare JSON arrays of strings), return and cache partial valid translations while omitting missing or invalid cue IDs, leave `page` mode and cache key derivation completely unchanged, and update the corresponding `Background translation modes` (and `Errors` `badResponse` cross-reference) rules in `docs/behavior.md`.

**Source:** `specs/2026-12-19/subtitle-resilience.md` (Issue `https://github.com/techeternalriverco/bilingual-web/issues/9`)

**Covers:** `#1, #4`

**Blocked by:** None (can start immediately)

- [x] `subtitle` mode translation prompts instruct the model to reply with a JSON array of numbered objects `[{"n": number, "text": string}]` matching only the input item numbers `n`, keep all existing language detection, target language naming, Taiwan `zh-TW` vocabulary/punctuation, spoken-caption conciseness, and omission of webpage marker/line-break rules, forbid translating, numbering, or returning the provided context (video title and any included preceding captions), and continue omitting the `Preceding captions` line (without emitting the literal `Preceding captions` label) when no nonblank context lines are provided.
- [x] `subtitle` mode response parsing safely extracts the JSON array payload even when wrapped in Markdown code fences or incidental surrounding prose (without breaking on brackets or quotes inside translated strings), matches numbered objects by integer `n` in `1..N` (ignoring unknown/out-of-range `n`, non-integer `n`, non-string or blank/whitespace-only `text`, and malformed entries, keeping the first valid translation when a valid `n` repeats), and accepts an exact-length bare JSON array of strings for backward compatibility (retaining non-empty strings and omitting blank entries while rejecting wrong-length string arrays).
- [x] In `subtitle` mode, when at least one requested uncached cue yields a valid non-empty string translation (`text.trim().length > 0`), the translation service writes only those valid fresh translations to the cache, returns cached hits combined with the valid fresh translations keyed by cue ID, and omits missing/invalid cue IDs without writing them to the cache.
- [x] In `subtitle` mode, when no valid entries can be parsed at all for the requested uncached cues (unparseable prose, non-array JSON, empty array, wrong-length string array, only out-of-range `n`, or only empty/non-string `text`), the translation service rejects as `badResponse` and writes nothing to the cache.
- [x] Webpage (`page` mode) prompt wording, strict string-array parsing, cache key derivation, `subtitle` IndexedDB cache key derivation, `page`/`subtitle` cache isolation, and background settings/key-replacement guards remain unchanged and green.
- [x] `docs/behavior.md` (`Background translation modes` and `Errors` `badResponse` wording) accurately documents the updated `subtitle` prompt, tolerant numbered-object parsing, exact-length string-array fallback, partial recovery/caching, and `badResponse` rejection without changing any documented `page` mode rules.

**Validation results:** All commands passed. TypeScript reported no errors, Vitest passed all 103 tests, and Biome checked 104 files with no diagnostics.

**Validation:**
- `pnpm compile` — verifies TypeScript types across the repository.
- `pnpm vitest run utils/translation-service.test.ts utils/background.test.ts` — verifies `subtitle` prompt format, tolerant numbered-object and exact-length string-array parsing, partial recovery and partial caching, `badResponse` rejection with zero cache writes, unchanged `page` mode and cache isolation behavior, and background subtitle forwarding.
- `pnpm lint` — verifies Biome formatting and linting rules pass.
