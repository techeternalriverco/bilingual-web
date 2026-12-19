Status: ready_for_planning
# YouTube subtitle playback-scoped error bar

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/10`

## Problem Statement

When YouTube bilingual subtitles are enabled, any failed lookahead batch (1–3 minutes ahead of playback) or previously skipped segment puts its cues into a session-wide failed set and keeps the overlay error bar (for example `Unexpected response from the model. [Retry]`) pinned beneath completely translated subtitles until the viewer manually clicks `Retry` or toggles subtitles off and on. Clicking `Retry` also retries older skipped segments before the active cue on screen, delaying recovery of what the viewer is watching right now.

## Solution

Scope the YouTube bilingual subtitle error bar and `Retry` behavior to active playback:

- For per-batch or segment failures (`badResponse`, `rateLimited`, `http`, `network`), display the error bar and `Retry` button only when at least one cue active at `video.currentTime` is failed (or undergoing a manual `Retry`), re-evaluating visibility live on `timeupdate`, `seeked`, batch settlement, manual `Retry`, and ad end.
- For account-wide blocking failures (`invalidKey`, `insufficientCredits`), display the error bar and `Retry` button immediately regardless of `video.currentTime` (even if the active cue already has a cached translation), and keep it visible until retried cleanly without another blocking failure or cleared on teardown/reset.
- When the viewer clicks `Retry`, submit failed cues at or after `video.currentTime` (including any currently active cue) first ahead of older failed cues from earlier in the video, while keeping `Retry` disabled until all retry batches and spawned automatic recovery settle and never resending already-translated or in-flight cues.
- Preserve all existing overlay, accessibility, layout, ad auto-hide, trusted-click isolation, and teardown cleanup invariants, and update `docs/behavior.md` to match.

## User Stories

1. As a YouTube viewer using bilingual subtitles, I want per-batch translation failures (`badResponse`, `rateLimited`, `http`, `network`) to show the error bar and `Retry` button only when at least one currently playing cue at `video.currentTime` is failed (or actively retrying), so that distant lookahead failures or older skipped segments do not pin an error bar beneath successfully translated subtitles.
2. As a YouTube viewer using bilingual subtitles, I want account-wide blocking failures (`invalidKey`, `insufficientCredits`) to show the error bar and `Retry` button immediately regardless of `video.currentTime` until resolved cleanly or torn down, so that I know immediately when no further uncached cues can translate.
3. As a YouTube viewer clicking `Retry` on the subtitle error bar, I want failed cues at or after `video.currentTime` (including the currently active cue) to be retried before older failed cues from earlier segments, while `Retry` stays disabled until the active retry settles and translated or in-flight cues are never resent, so that the subtitle currently on screen recovers as quickly as possible.
4. As a YouTube viewer and maintainer, I want all existing subtitle overlay accessibility, layout, ad auto-hide, click-isolation, trusted-activation, and teardown invariants to remain intact, and `docs/behavior.md` to accurately document playback-scoped error bar visibility and prioritized `Retry`.

## Implementation Decisions

- **Active-cue definition.**
  - A cue is active at playback time `currentTimeMs = video.currentTime * 1000` when `startMs <= currentTimeMs && currentTimeMs < endMs`, matching the subtitle overlay's cue rendering condition.

- **Per-batch failure visibility (`badResponse`, `rateLimited`, `http`, `network`).**
  - Show the error bar and `Retry` button only when at least one cue active at `video.currentTime` is in the failed set or is currently undergoing a manual `Retry` (including automatic recovery spawned by that manual `Retry`).
  - Re-evaluate error bar visibility live on `timeupdate`, `seeked`, batch settlement (success, failure, partial recovery, and retry settlement), manual `Retry` start, and ad removal/resume.
  - Keep the error bar hidden while watching successfully translated cues or silent gaps between cues (even when distant lookahead batches or earlier skipped cues are in the failed set).
  - When playback enters a failed cue via `timeupdate` or `seeked`, show the error bar with the latest failure message and `Retry`.
  - When playback advances or seeks past failed cues onto translated cues or a gap, hide the error bar; when the viewer seeks back onto a failed cue, show it again.
  - While an active cue is undergoing a manual `Retry` (including any spawned automatic recovery), keep the error bar visible with `Retry` disabled so the viewer sees in-progress feedback. As soon as the active cue receives a valid translation (or playback moves to cues that are neither failed nor retrying), hide the error bar even if other retry batches for non-active cues are still in flight.

- **Account-wide blocking failure visibility (`invalidKey`, `insufficientCredits`).**
  - Triggering `invalidKey` or `insufficientCredits` on any batch immediately shows the error bar and `Retry` button regardless of `video.currentTime` (including when the active cue already has a cached or rendered translation, or when playback is in a gap between cues).
  - Keep the error bar visible across `timeupdate` and `seeked` until the blocking condition clears.
  - If a concurrent per-batch failure occurs while an account-wide blocking failure is active, keep the blocking failure visible immediately across playback positions and display the blocking failure's message (latest blocking failure if multiple occur) until the blocking condition clears.
  - While a manual `Retry` started under an active blocking failure is in flight, keep the error bar visible with `Retry` disabled until all retry batches and any automatic recovery they start settle.
  - Clear the blocking failure state when:
    - a manual `Retry` settles with no `invalidKey` or `insufficientCredits` failure (hiding the error bar if no failed cues remain, or reverting to playback-scoped visibility if only per-batch failures remain); or
    - the subtitle session resets or tears down (toggling OFF, navigation, player or video replacement, `targetLanguage` or `model` change, API key removal, or content script invalidation).

- **Current-playback `Retry` prioritization.**
  - When the viewer triggers manual `Retry`, partition the currently failed cues into two groups relative to `currentTimeMs = video.currentTime * 1000`:
    1. **At or after current playback (`cue.endMs > currentTimeMs`):** includes any currently active cue (`startMs <= currentTimeMs && currentTimeMs < endMs`) and all upcoming failed cues, ordered in ascending playback order.
    2. **Before current playback (`cue.endMs <= currentTimeMs`):** older failed cues that already ended before `currentTimeMs`, ordered in ascending playback order.
  - Submit all batches for the at-or-after group first, followed by all batches for the before group. Keep the two groups in separate batches so every submitted batch stays in strictly ascending playback order, remains capped at 10 cues per batch, and computes its up to 3 preceding nonblank English context lines accurately from cues before the batch's first cue.
  - Never resend already-translated cues or cues currently in flight.
  - Keep `Retry` disabled until all retry batches and any automatic recovery they start settle, and ignore additional `Retry` activations while busy or during `.ad-showing`.
  - Continue normal forward lookahead while retries are in flight, merge concurrent failures and failed retries, and retain the latest failure message even when other batches succeed.

- **Overlay, accessibility, and session invariants.**
  - Preserve `role="status"` and `aria-live="polite"` on the error bar without causing spurious DOM re-insertions or redundant status churn when visibility and text have not changed across `timeupdate` events.
  - Preserve `.ytp-autohide` bottom clearance (`12px` with `.ytp-autohide`, `88px` when controls are visible, 180 ms transition unless reduced motion is preferred).
  - Preserve `.ad-showing` auto-hide: hide the entire overlay including errors during ads, keep native captions unhidden, pause lookahead and manual `Retry`, and on removal immediately restore the overlay, re-evaluate error bar visibility for the current playback time, redraw, and resume.
  - Preserve click-propagation isolation (`pointer-events: auto` only on the error bar; `Retry` clicks stop propagation to the player) and the trusted user activation check (`event.isTrusted && navigator.userActivation.isActive`) for manual `Retry`.
  - Continue displaying English cue text in both `bilingual` and `translationOnly` modes for untranslated or failed cues.
  - Preserve full error and retry state cleanup on toggle OFF, navigation, player/video replacement, settings resets (`targetLanguage`, `model`, key removal), and content script invalidation.

- **Product documentation (`docs/behavior.md`).**
  - Update `YouTube bilingual subtitles` in `docs/behavior.md` to document playback-scoped error bar visibility for per-batch failures (`badResponse`, `rateLimited`, `http`, `network`), immediate session-wide visibility and clear conditions for account-wide blocking failures (`invalidKey`, `insufficientCredits`), and current-playback `Retry` prioritization (at/after `video.currentTime` first, then earlier failed cues).

## Testing Decisions

- Test external, user- and caller-observable behavior rather than internal implementation details:
  - Verify per-batch failures (`badResponse`, `rateLimited`, `http`, `network`) keep the error bar hidden while the active cue at `video.currentTime` is translated (or during a silent gap) even when a distant lookahead batch or earlier segment failed; moving playback via `timeupdate` or `seeked` onto a failed cue displays the error bar with the latest failure message and `Retry`; advancing or seeking away to a translated cue hides the error bar; seeking back to the failed cue shows it again; and an active cue undergoing manual `Retry` keeps the error bar visible with `Retry` disabled until it translates or settles.
  - Verify account-wide blocking failures (`invalidKey`, `insufficientCredits`) display the error bar immediately even when the active cue at `video.currentTime` already has a translation, keep it visible across `timeupdate` and `seeked`, and clear it once retried cleanly without another blocking failure or on reset/teardown.
  - Verify clicking `Retry` submits failed cues at or after `video.currentTime` (including the currently active cue) before older failed cues in ascending batches of at most 10 cues with accurate preceding context, keeps `Retry` disabled until all retry batches and spawned recovery settle, and never resends already-translated or in-flight cues.
  - Verify existing overlay and session invariants remain green (`role="status"`, `aria-live="polite"`, `.ytp-autohide` clearance, `.ad-showing` auto-hide and resume re-evaluation, click-propagation isolation, trusted user activation check, and teardown/settings-reset cleanup), `docs/behavior.md` matches the updated behavior, and `pnpm verify` exits with code 0.
- Prior art: existing Vitest suites covering YouTube subtitle scheduling, overlay rendering, and bilingual subtitle playback.
- No new end-to-end tests are planned (none were requested in the issue).
- Manual checks after merge:
  - **Owner:** Lester.
  - **Prerequisites:** Build and load the unpacked extension in Chrome with a valid OpenRouter API key and a non-English target language.
  - **Check & expected evidence:** Enable bilingual subtitles on a YouTube watch page and verify during a partial or simulated batch failure that no error bar appears under successfully translated cues, the error bar with `Retry` appears when playback reaches a failed cue and disappears when seeking away to translated cues, and record pass/fail notes on the issue.

## Out of Scope

- Changes to `subtitle` mode prompts, response parsing, batch sizing (10 cues), or automatic retry/recovery logic (delivered separately in issue #9).
- Changes to webpage (`page` mode) inline paragraph error UI.
- Changes to transient in-player status notices (no English captions, target language already English, reload tab prompt).
