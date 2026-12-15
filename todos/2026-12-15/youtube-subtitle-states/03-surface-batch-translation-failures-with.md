Status: in_progress
# 03: Surface batch translation failures with failed-cue retry

**What to build:** When any YouTube subtitle batch fails with a typed failure (`invalidKey`, `insufficientCredits`, `rateLimited`, `http`, `network`, or `badResponse`, including a reply missing a requested cue ID), write nothing to the IndexedDB cache, keep showing English original cues without interrupting playback, and display a non-intrusive English failure status bar with an interactive Retry button inside the overlay's Shadow DOM that lets the user retry only the failed cues.

**Source:** `specs/2026-12-15/youtube-subtitle-states.md`

**Covers:** #5

**Blocked by:** 01

- [x] A failed subtitle batch across all six typed failures (`invalidKey`, `insufficientCredits`, `rateLimited`, `http`, `network`, `badResponse`) writes nothing to the IndexedDB translation cache, does not interrupt playback or turn bilingual subtitles OFF, and keeps English cues visible in both `bilingual` and `translationOnly` modes while keeping failed cues out of automatic `timeupdate`/`seeked` retry loops.
- [x] A successful reply that omits any requested cue ID treats those missing cues as a `badResponse` failure without dropping already-received translations for the other cues.
- [x] Failing a batch surfaces a non-intrusive `role="status"` failure bar inside the overlay's Shadow DOM (DOM text APIs only) displaying `failureMessage(failure)` and a `<button type="button">` labeled `messages.retry` (`"Retry"`), positioned with `.ytp-autohide` bottom clearance and hidden with the overlay during `.ad-showing`.
- [x] The overlay host and cue box stay `pointer-events: none` while only the failure status bar / Retry button accepts pointer events, and clicking Retry stops event propagation so it never toggles player playback or reaches host listeners.
- [x] Clicking Retry re-sends only the currently failed cue indices in playback order through `translateBatch` (`kind: 'subtitle'`, video `title`, up to 3 preceding nonblank English context lines, batched up to 20 cues per request), never re-sending already-succeeded or in-flight cues, and disables the Retry button (ignoring repeat clicks) until all batches of the in-flight retry settle.
- [x] Successful retry batches immediately render active cue translations; failed retry batches cache nothing, retain only still-failed cues, and update the status message; once all retry batches settle, the failure bar clears if no failed cues remain or stays visible with Retry re-enabled (and the latest failure message) if any failed cues remain (including from concurrent lookahead failures); turning OFF, switching videos, replacing player/video, changing `targetLanguage`/`model`, removing the API key, or invalidating discards late retry replies and clears the failure state.

**Validation:** `pnpm test utils/youtube-scheduler.test.ts utils/youtube-overlay.test.ts utils/youtube-subtitles.test.ts utils/translation-service.test.ts` (verifies zero cache writes on subtitle failure, typed failure messaging, Retry click isolation, failed-only retry batching, multi-batch/concurrent retry button settlement, `.ad-showing` hiding, and reset/cleanup); `pnpm compile` and `pnpm lint` (verifies TypeScript compilation, formatting, and lint rules).

**Validation results:** All 123 targeted tests passed. `pnpm compile` and `pnpm lint` passed.
