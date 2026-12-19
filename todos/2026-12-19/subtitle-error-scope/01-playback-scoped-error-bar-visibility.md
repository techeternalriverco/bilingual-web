Status: in_progress
# 01: Playback-scoped error bar visibility

**What to build:** Scope the YouTube bilingual subtitle error bar and `Retry` button to active playback for per-batch failures (`badResponse`, `rateLimited`, `http`, `network`) while showing account-wide blocking failures (`invalidKey`, `insufficientCredits`) immediately regardless of playback position, re-evaluating visibility live on `timeupdate`, `seeked`, batch settlement, manual `Retry` start, and ad end/resume without redundant status DOM churn.

**Source:** `specs/2026-12-19/subtitle-error-scope.md` (Issue `https://github.com/techeternalriverco/bilingual-web/issues/10`)

**Covers:** `#1, #2`

**Blocked by:** None (can start immediately)

- [x] For per-batch failures (`badResponse`, `rateLimited`, `http`, `network`), show the subtitle overlay error bar and `Retry` button only when at least one cue active at `video.currentTime` (`startMs <= currentTimeMs && currentTimeMs < endMs`, where `currentTimeMs = video.currentTime * 1000`) is in the failed set or currently undergoing a manual `Retry` (including automatic recovery spawned by that manual `Retry`).
- [x] Re-evaluate error bar visibility live on `timeupdate`, `seeked`, batch settlement (success, failure, partial recovery, and retry settlement), manual `Retry` start, and ad removal/resume: keep the bar hidden while watching translated cues or silent gaps between cues even if a distant lookahead batch or earlier skipped segment failed; show the bar with the latest failure message and `Retry` when playback enters a failed cue; hide it again when playback advances or seeks past failed cues to translated cues or a gap; and show it again if the viewer seeks back onto a failed cue.
- [x] While an active cue is undergoing a manual `Retry` (including spawned automatic recovery), keep the error bar visible with `Retry` disabled; hide the error bar as soon as the active cue receives a valid translation or playback moves to cues that are neither failed nor retrying, even if other retry batches for non-active cues are still in flight.
- [x] For account-wide blocking failures (`invalidKey`, `insufficientCredits`), show the error bar and `Retry` button immediately whenever triggered (even if the active cue already has a cached or rendered translation, or playback is in a gap between cues) and keep it visible across `timeupdate` and `seeked`, displaying the latest blocking failure message even if a concurrent per-batch failure also occurs.
- [x] Keep the error bar visible with `Retry` disabled while a manual `Retry` started under an active blocking failure is in flight, and clear the blocking failure state when manual `Retry` settles without another `invalidKey` or `insufficientCredits` failure (hiding the bar if no failed cues remain, or reverting to playback-scoped visibility if only per-batch failures remain) or on session reset/teardown (toggle OFF, navigation, player/video replacement, `targetLanguage`/`model` change, API key removal, or invalidation).
- [x] Avoid redundant status DOM re-insertions or unchanged text rewrites across `timeupdate` ticks while preserving `role="status"` and `aria-live="polite"`, and update affected existing scheduler tests to match the playback-scoped error visibility contract.

**Validation:**
- `pnpm compile` — verifies TypeScript types across the repository.
- `pnpm vitest run utils/youtube-scheduler.test.ts utils/youtube-overlay.test.ts utils/youtube-subtitles.test.ts` — verifies per-batch playback-scoped error visibility across `timeupdate`, `seeked`, batch settlement, active-cue retry, and ad resume, immediate account-wide blocking failure visibility and clearing, and non-churning polite status rendering.
- `pnpm lint` — verifies Biome formatting and linting rules pass.

**Validation results:** `pnpm compile` passed; all 72 tests in the three listed suites passed; `pnpm lint` passed.
