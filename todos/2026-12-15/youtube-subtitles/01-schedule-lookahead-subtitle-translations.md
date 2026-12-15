Status: in_progress
# 01: Schedule lookahead subtitle translations with seek prioritization

**What to build:** A lookahead subtitle translation scheduler that translates only a sliding forward window of English cues around the current playback time via the background `subtitle` translation mode (with video title and preceding context lines), reprioritizes cues around the new playback time while discarding stale unsubmitted queued batches on `seeked`, skips already-handled cues per generation (including failed batches without infinite retry loops), and resets cleanly on cancel or live `targetLanguage`/`model` changes.

**Source:** `specs/2026-12-15/youtube-subtitles.md` (`https://github.com/techeternalriverco/bilingual-web/issues/6`)

**Covers:** `#4`

**Blocked by:** None (can start immediately)

- [x] Starting the scheduler for a list of English cues translates only a forward lookahead window anchored at `video.currentTime`: the active cue (`endMs > currentTimeMs`) plus upcoming cues starting within the next 180 seconds (3 minutes), capped at 40 cues, without requesting cues outside that window up front.
- [x] Untranslated cues in the window are grouped in playback order into batches of up to 20 cues (sending smaller remainder or short-window batches as-is), with follow-on batches kept queued locally rather than dispatching every batch in the window simultaneously.
- [x] Every translation request routes through the background `subtitle` mode (`kind: 'subtitle'`) with the video `title`, up to 3 non-empty English cue lines immediately preceding the first cue of that batch as `context` (omitted when none precede the batch), and ordered `{ id, text }` cue entries in `paragraphs`.
- [x] As playback advances (`timeupdate`), newly entering untranslated cues in the forward window are enqueued without re-requesting cues that are already translated, already queued, currently in flight, or whose batch has already failed in the current translation generation.
- [x] On `seeked`, all stale unsubmitted queued batches are discarded immediately and cues around the new `video.currentTime` are prioritized and submitted first.
- [x] A failed batch marks its cues as failed for the current generation (preventing automatic `timeupdate`/`seeked` retry loops), leaves untranslated cues without throwing or retry UI, and allows subsequent untranslated batches to proceed.
- [x] Resetting for a live `targetLanguage` or `model` change clears in-memory translations and queued batches, advances the generation so late replies from the old setting are ignored, and re-schedules the forward window from `video.currentTime`.
- [x] Stopping/disposing the scheduler advances the generation, discards queued batches, stops playback event handling, and ignores any late in-flight replies.

**Validation results:** `pnpm test utils/youtube-scheduler.test.ts` passed (3 tests). `pnpm compile` and `pnpm lint` passed.

**Validation:**
- `pnpm test <scheduler test file>` — verifies forward window bounds (180 s / 40 cues), batching up to 20 cues, `kind: 'subtitle'` requests with `title` and up to 3 preceding `context` lines, `timeupdate` sliding advance, `seeked` reprioritization and stale unsubmitted batch discard, failed-batch settlement without retry loops, `targetLanguage`/`model` generation reset, and stop/disposal cleanup.
- `pnpm compile` — verifies TypeScript types check cleanly.
- `pnpm lint` — verifies Biome formatting and linting pass with no disallowed comments.
