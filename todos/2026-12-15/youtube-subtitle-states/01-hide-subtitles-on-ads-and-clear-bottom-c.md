Status: in_progress
# 01: Hide subtitles on ads and clear bottom controls

**What to build:** While YouTube plays an ad (`.html5-video-player.ad-showing`), automatically hide the main video's bilingual subtitle overlay, leave YouTube's native `.ytp-caption-window-container` unhidden, and pause all lookahead subtitle scheduling while keeping subtitles toggled ON; restore the overlay, native CC hiding, current-time cues, and lookahead scheduling immediately when `.ad-showing` is removed. Dynamically lift the subtitle overlay above YouTube's bottom control bar when `.ytp-autohide` is absent on `.html5-video-player` and settle it back to its resting offset when `.ytp-autohide` is present, with a smooth transition disabled under `prefers-reduced-motion: reduce`.

**Source:** `specs/2026-12-15/youtube-subtitle-states.md`

**Covers:** #1, #2

**Blocked by:** None (can start immediately)

- [x] Adding `.ad-showing` to `.html5-video-player` immediately hides the bilingual subtitle overlay and restores native `.ytp-caption-window-container` visibility while keeping the toggle ON (`aria-pressed="true"`); removing `.ad-showing` immediately restores the overlay, re-renders cues for `video.currentTime`, and hides native captions again.
- [x] Mounting the overlay while `.ad-showing` is already present keeps the overlay hidden, leaves native captions visible, and holds initial lookahead scheduling until `.ad-showing` is removed; toggling OFF during an ad still stops and cleans up immediately.
- [x] While `.ad-showing` is active, all lookahead scheduling triggers (initial mount, follow-on batches after an in-flight batch settles, live `targetLanguage`/`model` resets, and `timeupdate`/`seeked` events) are paused so ad playback time never requests main-video subtitle batches; removing `.ad-showing` resumes lookahead scheduling from `video.currentTime`.
- [x] The subtitle overlay's bottom offset initializes from `.html5-video-player`'s initial `.ytp-autohide` state and dynamically shifts upward (clearly above a ~60–80 px bottom control bar) when `.ytp-autohide` is absent, returning to its lower resting offset when `.ytp-autohide` is present, with a smooth transition disabled under `prefers-reduced-motion: reduce`.
- [x] Existing overlay pointer-transparency, responsive sizing, native CC restoration, and cleanup behavior continue passing without regressions.

**Validation:** `pnpm test utils/youtube-overlay.test.ts utils/youtube-scheduler.test.ts utils/youtube-subtitles.test.ts` (verifies `.ad-showing` overlay hiding/restoration, native CC handling, scheduling pause/resume across all triggers, and `.ytp-autohide` dynamic bottom clearance); `pnpm compile` and `pnpm lint` (verifies TypeScript compilation, formatting, and lint rules).

**Validation results:** All 39 targeted tests passed. `pnpm compile` and `pnpm lint` passed.
