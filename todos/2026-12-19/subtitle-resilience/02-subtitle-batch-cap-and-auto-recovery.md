Status: in_progress
# 02: Subtitle batch cap and auto recovery

**What to build:** Cap each submitted YouTube subtitle batch (both forward lookahead and manual `Retry`) at 10 cues within the existing 180-second / 40-cue lookahead window, add bounded one-time automatic recovery per cue per translation generation for multi-cue `badResponse` batches (splitting in half) and partially succeeding batches with omitted cue IDs (resending only omitted cues), keep `invalidKey`/`insufficientCredits`/`rateLimited`/`http`/`network` failures, single-cue `badResponse` batches, and zero-translation skipped replies free of automatic retries, prevent retry loops on repeated `timeupdate`/`seeked` events, preserve ad-pause, generation-reset, and manual `Retry` busy semantics, and update `YouTube bilingual subtitles` in `docs/behavior.md`.

**Source:** `specs/2026-12-19/subtitle-resilience.md` (Issue `https://github.com/techeternalriverco/bilingual-web/issues/9`)

**Covers:** `#2, #3, #4`

**Blocked by:** `01`

- [x] YouTube subtitle scheduling keeps the 180-second / 40-cue forward lookahead window and caps every submitted `subtitle` batch at 10 cues instead of 20 cues for both normal lookahead and manual `Retry`, preserving existing video title and up to 3 nonblank preceding-caption context lines on lookahead, recovery, and manual `Retry` batches.
- [x] When a submitted `subtitle` batch of more than 1 cue rejects with `badResponse`, cues that already used their one automatic recovery attempt in the current generation are marked failed, and remaining eligible cues (when not in an ad) are marked as recovered and automatically resent once—split into two non-empty consecutive halves when more than 1 eligible cue remains (e.g., 10 → 5 + 5), or sent alone when 1 eligible cue remains; single-cue `badResponse` batches are never split or automatically retried.
- [x] When a submitted `subtitle` batch resolves with at least one valid translation among its requested cues while omitting other cue IDs, returned translations render immediately, already-recovered omitted cues are marked failed as `badResponse`, and remaining eligible omitted cues (when not in an ad) are marked as recovered and automatically resent once as a single batch in playback order before marking any still-untranslated cues as failed; a resolved reply with zero translations for the batch's cues triggers no automatic recovery and marks cues failed as `badResponse` (preserving explicit manual `Retry` after key replacement on all-miss batches).
- [x] No cue is automatically retried more than once per translation generation (resetting on `reset()` / `stop()`), `invalidKey`, `insufficientCredits`, `rateLimited`, `http`, and `network` failures trigger zero automatic retries, repeated `timeupdate` and `seeked` events never trigger a retry loop, recovering cues stay pending without prematurely flashing errors, manual `Retry` stays disabled until spawned recovery batches settle, no automatic recovery request starts during `.html5-video-player.ad-showing`, and stale replies from previous generations are ignored.
- [x] `docs/behavior.md` (`YouTube bilingual subtitles`) accurately documents the 10-cue batch cap (lookahead and manual `Retry`), bounded one-time automatic split/missing-cue recovery for `badResponse`/missing IDs only, zero auto-retry for other errors, and the key-replacement behavior on all-miss vs. mixed cached-hit batches.

**Validation results:** All commands passed. TypeScript reported no errors, Vitest passed all 151 tests, and Biome checked 104 files with no diagnostics.

**Validation:**
- `pnpm compile` — verifies TypeScript types across the repository.
- `pnpm vitest run utils/youtube-scheduler.test.ts utils/translation-service.test.ts utils/youtube-subtitles.test.ts` — verifies the 10-cue lookahead and manual `Retry` batch limit, multi-cue `badResponse` half-splitting, partial missing-cue single-pass recovery, per-generation 1-recovery cap, zero auto-retry on non-`badResponse` failures and zero-translation skipped replies, no `timeupdate`/`seeked` retry loops, `Retry` busy state, ad pause, generation reset, and end-to-end subtitle integration.
- `pnpm lint` — verifies Biome formatting and linting rules pass.
