Status: in_progress
# 02: Prioritized retry invariants and docs

**What to build:** Prioritize manual `Retry` so failed cues at or after `video.currentTime` (including any currently active cue) are submitted in ascending batches ahead of older failed cues from earlier segments without resending already-translated or in-flight cues, confirm all overlay and session invariants remain intact, and update `YouTube bilingual subtitles` in `docs/behavior.md`.

**Source:** `specs/2026-12-19/subtitle-error-scope.md` (Issue `https://github.com/techeternalriverco/bilingual-web/issues/10`)

**Covers:** `#3, #4`

**Blocked by:** `01`

- [x] When manual `Retry` is triggered, partition currently failed cues relative to `currentTimeMs = video.currentTime * 1000` into cues at or after current playback (`cue.endMs > currentTimeMs`, including any active cue where `startMs <= currentTimeMs && currentTimeMs < endMs`) and older cues that already ended before current playback (`cue.endMs <= currentTimeMs`), submitting all ascending batches (capped at 10 cues each) for the at-or-after group before the separate ascending batches (capped at 10 cues each) for the older group, with up to 3 nonblank preceding English context lines computed accurately for each batch.
- [x] Manual `Retry` never resends already-translated cues or cues currently in flight, keeps `Retry` disabled until all retry batches and any automatic recovery they start settle, ignores repeated activations while busy or during `.ad-showing`, continues normal forward lookahead while retrying, and merges concurrent failures and failed retries while keeping the latest failure message even when other batches succeed.
- [x] Preserve and verify all existing overlay and session invariants: `role="status"`, `aria-live="polite"`, `.ytp-autohide` bottom clearance (`12px` with `.ytp-autohide`, `88px` when controls are visible), `.ad-showing` auto-hide (hiding overlay and errors during ads, restoring and re-evaluating error visibility for current playback time on removal), click-propagation isolation (`pointer-events: auto` only on the error bar and `stopPropagation()` on `Retry` clicks), trusted user activation check (`event.isTrusted && navigator.userActivation.isActive`) for `Retry`, English cue fallback in both `bilingual` and `translationOnly` modes, and full error/retry cleanup on toggle OFF, navigation, player/video replacement, settings resets (`targetLanguage`, `model`, key removal), and invalidation.
- [x] Update `YouTube bilingual subtitles` in `docs/behavior.md` to accurately document playback-scoped error bar visibility (distinguishing per-batch failures `badResponse`, `rateLimited`, `http`, `network` from account-wide blocking failures `invalidKey`, `insufficientCredits` and their clear conditions) and current-playback `Retry` prioritization.

**Validation:**
- `pnpm compile` — verifies TypeScript types across the repository.
- `pnpm vitest run utils/youtube-scheduler.test.ts utils/youtube-overlay.test.ts utils/youtube-subtitles.test.ts` — verifies current-playback `Retry` prioritization, batching and context ordering, no duplicate resends of translated or in-flight cues, overlay/ad/click/trusted-activation/teardown invariants, and end-to-end subtitle playback integration.
- `pnpm lint` — verifies Biome formatting and linting rules pass.

**Validation results:** `pnpm compile` passed; all 73 tests in the three listed suites passed; `pnpm lint` passed.
