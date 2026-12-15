Status: implementing
# YouTube subtitle playback states and edge cases

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/7`

## Problem Statement

YouTube bilingual subtitles work for straightforward playback on newly loaded tabs, but everyday viewing hits real-world playback states and edge cases: pre-roll and mid-roll ads play in the same `.html5-video-player`, YouTube's bottom control bar slides in and out over the bottom of the frame, some videos have no English caption track, some users have `targetLanguage` set to `en`, OpenRouter subtitle batches can fail transiently, and watch tabs left open across an extension install or reload lack the `document_start` `MAIN`-world caption bridge. Today those states can leak main-video captions over ads, overlap the scrub bar, fail silently without telling the user why, leave failed cues without a retry control, or waste API calls when `targetLanguage` is already `en`.

## Solution

Harden YouTube bilingual subtitle playback across all six real-world states: automatically hide the main video's bilingual subtitle overlay (and pause lookahead scheduling) while `.html5-video-player` has `.ad-showing` and restore seamlessly when the ad ends; dynamically raise the subtitle overlay's bottom offset when `.ytp-autohide` is absent (controls visible) and settle it back down when `.ytp-autohide` is present; guard clicks on videos with no English captions or when `targetLanguage === 'en'` so zero OpenRouter requests are sent, native CC stays visible, and a clear English status notice from `utils/messages.ts` is shown; surface a non-intrusive English failure status with an interactive Retry action for failed subtitle batches while writing nothing to cache and keeping English cues visible; recover on pre-existing open YouTube tabs where the `MAIN`-world bridge is absent by attempting one on-demand `MAIN`-world bridge injection in the top frame and falling back to a clear English reload prompt without unhandled errors; and consolidate the complete YouTube bilingual subtitles rules in `docs/behavior.md`.

## User Stories

1. As a YouTube viewer watching a video with pre-roll or mid-roll ads, I want the main video's bilingual subtitle overlay to hide automatically while an ad is playing (`.html5-video-player.ad-showing`) and restore seamlessly when main video playback resumes, so that main-video subtitles never appear over ad footage.
2. As a YouTube viewer hovering over the player or pausing playback, I want the bilingual subtitle overlay to lift above YouTube's bottom control bar when `.ytp-autohide` is absent and settle back down when `.ytp-autohide` is present, so that subtitles never overlap the progress bar or player controls.
3. As a YouTube viewer clicking the bilingual subtitle button on a video with no English caption track (or with no displayable English cues), I want YouTube's native CC layer to remain unhidden, zero OpenRouter requests to be sent, and a clear English status notice to explain why bilingual subtitles could not turn on, so that the button never fails silently.
4. As a YouTube viewer whose `targetLanguage` is set to `en`, I want clicking the bilingual subtitle button (or switching `targetLanguage` to `en` live) to send zero OpenRouter requests, keep native CC unhidden, and display a clear English status notice, so that the extension never wastes API calls translating English into English.
5. As a YouTube viewer whose subtitle translation batch encounters an OpenRouter failure (`invalidKey`, `insufficientCredits`, `rateLimited`, `http`, `network`, or `badResponse`), I want nothing to be cached for the failed batch, the English original cues to stay visible without interrupting playback, and a non-intrusive English failure status with a Retry button to let me retry only the failed cues, so that transient or fixable errors recover smoothly.
6. As a YouTube viewer clicking the bilingual subtitle button on a watch tab that was already open before extension install, update, or reload (where the `document_start` `MAIN`-world caption bridge is absent), I want the extension to recover safely by dynamically injecting the `MAIN`-world bridge once before triggering English captions, or to show a clear English reload prompt if recovery cannot complete, without unhandled errors or silent failure.
7. As a user and maintainer, I want all added UI copy to be English in `utils/messages.ts`, all injected subtitle UI to remain excluded from webpage translation, and `docs/behavior.md` to consolidate the complete YouTube bilingual subtitles specification matching the implementation.

## Implementation Decisions

- **English UI strings (`utils/messages.ts`).**
  - Keep existing English subtitle and error strings in `utils/messages.ts` unchanged (`"Bilingual subtitles"`, `"Turn on bilingual subtitles"`, `"Turn off bilingual subtitles"`, `"Set your OpenRouter API key to start translating."`, `"Retry"`, and the six typed failure messages returned by `failureMessage`).
  - Add three new English strings in `utils/messages.ts`:
    - `subtitleNoEnglishCaptions`: `"No English captions available for this video."`
    - `subtitleTargetAlreadyEnglish`: `"Target language is already English."`
    - `subtitleReloadTab`: `"Reload this YouTube tab to enable bilingual subtitles."`
  - Render all user-visible text with DOM text APIs only (never `innerHTML`).

- **Ad playback auto-hide (`.html5-video-player.ad-showing`).**
  - Observe `.html5-video-player`'s `ad-showing` class from mount time onward (handling both an ad already playing at mount and ads starting or ending mid-playback).
  - While `.html5-video-player` has `.ad-showing`:
    - Immediately hide the main video's bilingual subtitle overlay (including any active failure status bar inside it) so main-video subtitle UI never appears over ad footage. Transient in-player click or settings feedback notices remain visible during ads so user actions never fail silently.
    - Do not hide YouTube's native `.ytp-caption-window-container` while `.ad-showing` is present.
    - Pause all lookahead subtitle scheduling while `.ad-showing` is present (initial mount scheduling, follow-on scheduling after an in-flight batch settles, live `targetLanguage`/`model` resets, and `timeupdate`/`seeked` events) so the ad's `video.currentTime` does not request translations for the wrong part of the main video.
    - Keep bilingual subtitles toggled ON (`aria-pressed="true"`).
  - When `.ad-showing` is removed from `.html5-video-player`:
    - Immediately restore the bilingual subtitle overlay and native `.ytp-caption-window-container` hiding, re-render active cues for the main video's current `video.currentTime`, restore any active failure status bar if failed cues remain, and resume lookahead scheduling from `video.currentTime`.
  - Turning bilingual subtitles OFF during an ad still stops and cleans up immediately as usual.

- **Bottom control bar clearance (`.ytp-autohide`).**
  - Observe `.html5-video-player`'s `ytp-autohide` class from mount time onward and update bottom clearance immediately whenever `.ytp-autohide` is added or removed.
  - When `.ytp-autohide` is present (controls auto-hidden), place the subtitle container at its lower resting bottom offset near the bottom edge of `.html5-video-player`.
  - When `.ytp-autohide` is absent (controls visible), shift the subtitle container upward to a strictly greater bottom offset that clears YouTube's bottom control bar and scrub bar across normal, theater, and fullscreen player sizes (clearing a ~60–80 px bottom control bar).
  - Animate offset changes smoothly, disabling the transition under `prefers-reduced-motion: reduce`.
  - Apply the same `.ytp-autohide` bottom clearance to the failure status bar and in-player status notices so none of them overlap YouTube's bottom control bar.

- **In-player status notices (no English captions, `targetLanguage === 'en'`, reload prompt).**
  - Render status notices in a dedicated plain-TypeScript Shadow DOM host inside `.html5-video-player` (separate from the active subtitle overlay host `[data-bw-subtitles]` so showing a notice while subtitles are OFF never hides native `.ytp-caption-window-container` and never mounts an active subtitle overlay).
  - Style the notice as a non-intrusive, pointer-transparent status pill (`role="status"`, `aria-live="polite"`, white text on a translucent dark background) so it works across normal, theater, and fullscreen views without intercepting video clicks.
  - While a status notice is active, also reflect its text in the player button's `title` tooltip; when the notice clears, restore the button's normal `title` (`messages.noApiKeyPrompt`, `messages.subtitleOn`, or `messages.subtitleOff`).
  - Auto-dismiss status notices after 5 seconds (5,000 ms). Clear any active notice and cancel its timer immediately on the next toggle click, video switch or leaving `/watch`, player replacement, content script invalidation, or a live settings change that supersedes it (such as `hasApiKey` becoming `false` or `targetLanguage` changing away from `en` while the `en` notice is shown).
  - Exclude the notice host and its descendants from webpage paragraph collection and hover targeting via a valid CSS simple/compound selector in `EXCLUDED_SELECTOR`, and remove any stale or cloned notice hosts on mount, navigation, and invalidation.

- **No English captions and `targetLanguage === 'en'` guards.**
  - API key gate precedence remains unchanged: when `hasApiKey` is `false`, clicking the player button opens the extension options page without requesting captions, hiding native CC, or sending OpenRouter requests. When initial page settings fail to load, stay OFF without showing a notice and keep the default OFF tooltip.
  - When `hasApiKey` is `true` and `targetLanguage === 'en'`:
    - Clicking the player button keeps bilingual subtitles OFF (`aria-pressed="false"`), does not request captions or hide native `.ytp-caption-window-container`, sends zero OpenRouter requests, and shows `messages.subtitleTargetAlreadyEnglish`.
    - If `targetLanguage` changes live to `'en'` while bilingual subtitles are ON, immediately turn bilingual subtitles OFF, stop scheduling, remove the overlay, restore native `.ytp-caption-window-container` visibility, send zero OpenRouter requests, and show `messages.subtitleTargetAlreadyEnglish`.
  - When `hasApiKey` is `true`, `targetLanguage !== 'en'`, and clicking the player button yields `no-english-track` or zero displayable cues (`endMs > startMs`):
    - Revert bilingual subtitles to OFF (`aria-pressed="false"`), keep native `.ytp-caption-window-container` unhidden, send zero OpenRouter requests, and show `messages.subtitleNoEnglishCaptions`.

- **Batch translation failure and Retry.**
  - All six typed failures (`invalidKey`, `insufficientCredits`, `rateLimited`, `http`, `network`, `badResponse`) travel from the background translation service to the YouTube subtitle scheduler. If a successful reply omits any requested cue ID, treat those missing cues as a `badResponse` failure.
  - A failed subtitle batch writes nothing to the IndexedDB translation cache.
  - When a subtitle batch fails:
    - Do not interrupt playback or turn bilingual subtitles OFF.
    - Keep English original cues visible in the overlay for untranslated/failed cues (in both `bilingual` and `translationOnly` modes).
    - Keep failed cues excluded from automatic `timeupdate`/`seeked` re-scheduling so playback events never trigger an automatic retry loop, while allowing subsequent untranslated lookahead batches to proceed normally.
    - Surface a non-intrusive English failure status inside the overlay's Shadow DOM (`role="status"`, `aria-live="polite"`) displaying `failureMessage(failure)` and a `<button type="button">` labeled `messages.retry` (`"Retry"`).
    - Keep the overlay host and cue box `pointer-events: none` so clicks on the video pass through, while making only the failure status bar / Retry button pointer-interactive (`pointer-events: auto`) and stopping click propagation on the Retry button so clicking it never pauses/plays the video or reaches host listeners.
  - Clicking Retry:
    - Re-sends only the currently failed cue indices in playback order through the same background `subtitle` translation path (`kind: 'subtitle'`, video `title`, up to 3 preceding nonblank English cue lines as `context`, batched up to 20 cues per request). Already-succeeded cues and currently in-flight cues are never re-sent.
    - Disables the Retry button (and ignores repeat clicks) until all batches of the in-flight retry settle.
    - For each retry batch that succeeds, immediately updates the displayed overlay for any active cues; for each retry batch that fails again, caches nothing, keeps English cues visible, retains only the still-failed cues in the failed set, and updates the status text to the latest failure's message.
    - Once all batches of the in-flight retry have settled, clears the failure status if no failed cues remain, or keeps the failure status (showing the latest failure message) and re-enables the Retry button if any failed cues remain (whether from a failed retry batch or a concurrent lookahead failure).
    - If a separate lookahead batch succeeds while earlier failed cues remain, keeps the failure status and Retry button visible for the remaining failed cues. If a separate lookahead batch fails while earlier failed cues exist, merges the newly failed cues into the failed set and updates the status message to the latest failure.
    - Discards late retry replies after turning OFF, switching videos, replacing the player/video, changing `targetLanguage` or `model`, removing the API key, or invalidating the content script, and clears the failure status on all of those transitions.

- **Pre-existing open YouTube tabs recovery and reload prompt.**
  - Keep extension manifest permissions (`storage`, `scripting`, `activeTab`), host permissions (`https://openrouter.ai/*`), and manifest `content_scripts` registration unchanged.
  - Keep the existing programmatic caption-capture API contract (`getCaptionState` and `requestEnglishCaptions` with reasons `unsupported-page`, `player-unavailable`, `no-english-track`, `timeout`, `aborted`) intact for direct callers.
  - When the user clicks the bilingual subtitle button and the `MAIN`-world caption bridge is absent (no `MAIN`-world bridge confirmed the caption inspection before timeout):
    - Send a background runtime request asking the service worker to dynamically inject the `MAIN`-world YouTube bridge script (`content-scripts/youtube.js`, `world: 'MAIN'`, `target: { tabId, documentIds: [sender.documentId] }`) into the validated top-frame sender document.
    - The background handler accepts requests only from an active top-frame sender (`sender.tab?.id !== undefined`, `sender.frameId === 0`, non-empty `sender.documentId`, active `documentLifecycle` when present) whose URL origin is `https://www.youtube.com` (failing closed when any check or `sender.documentId` is missing), deduplicates concurrent bridge injections per document, and returns a boolean success result without throwing unhandled rejections.
    - If dynamic injection succeeds and the click session is still current (not toggled OFF, navigated, replaced, or invalidated), retry `requestEnglishCaptions()` once:
      - `ready` with displayable cues: proceed normally into active bilingual subtitles.
      - `no-english-track` or zero displayable cues: revert to OFF, keep native CC unhidden, send zero OpenRouter requests, and show `messages.subtitleNoEnglishCaptions`.
      - `player-unavailable` or `timeout`: revert to OFF, keep native CC unhidden, send zero OpenRouter requests, and show `messages.subtitleReloadTab`.
      - `aborted` or `unsupported-page`: revert silently to OFF.
    - If dynamic injection fails or is rejected (for example, `activeTab` is not granted or the extension context is invalidated), handle the error cleanly with no unhandled rejections, revert to OFF, keep native CC unhidden, send zero OpenRouter requests, and show `messages.subtitleReloadTab`.
  - If a live `MAIN`-world bridge is already present (confirmed the inspection) and returns `player-unavailable` or `timeout`, do not inject a duplicate `MAIN`-world bridge; revert to OFF, keep native CC unhidden, send zero OpenRouter requests, and show `messages.subtitleReloadTab`.

- **Product rules (`docs/behavior.md`).**
  - Consolidate and update `docs/behavior.md` so `Extension surfaces`, `YouTube bilingual subtitles`, and cross-references to `Errors` and `UI text` accurately document every implemented edge case and exact English UI string (`ad-showing` auto-hide and scheduling pause, `.ytp-autohide` bottom clearance with reduced-motion handling, no-English-captions and `targetLanguage === 'en'` notices and zero-request guards, batch failure status and Retry behavior with zero caching on failure, pre-existing tab on-demand `MAIN`-world bridge injection and reload prompt fallback, and webpage coexistence exclusions for the button, overlay, and status notice).

## Testing Decisions

- Test external, user-observable behavior only (ad overlay hiding/restoration and scheduling pause on `.ad-showing`, bottom offset lifting and settling on `.ytp-autohide`, zero OpenRouter requests and unhidden native CC with expected `utils/messages.ts` copy on no English captions and `targetLanguage === 'en'` including live `targetLanguage` changes, zero IndexedDB cache writes on failed subtitle batches across typed failures, English cue retention, failure status display, Retry click isolation and retrying only failed cues, pre-existing tab missing-bridge dynamic `MAIN`-world injection recovery and reload-prompt fallback without unhandled errors, background origin/frame/document validation and injection deduplication, webpage translation exclusion of all injected subtitle elements, and `docs/behavior.md` consistency), never private helper structure or internal implementation details.
- Verify that all added UI strings are English and defined in `utils/messages.ts`, `docs/behavior.md` matches every implemented rule, and `pnpm verify` (`lint`, `compile`, `test`, `check:zip`) passes with exit code 0.
- Prior art: existing Vitest + jsdom suites in the repository covering YouTube subtitles, overlay, scheduler, caption capture, background messaging/injection, translation cache/service, and paragraph collection exclusions, plus the Chromium layout fixture for player overlay geometry.
- No new end-to-end tests are planned (none were requested in the issue).
- Manual checks after merge:
  - **Owner:** Lester.
  - **Prerequisites:** Build and load the unpacked extension in Chrome with a valid OpenRouter API key configured.
  - **Check & expected evidence:** On real YouTube watch pages, verify: (a) an ad hides main-video bilingual subtitles until the ad finishes, (b) moving the pointer in and out of the player smoothly shifts subtitles above the progress bar, (c) a video with no English captions and `targetLanguage = en` each show a clear notice without sending requests, and (d) a YouTube tab left open across an extension reload recovers cleanly or shows a clear reload hint. Record observed results for each case on the issue.

## Out of Scope

- Right-side bilingual transcript / script panel.
- Auto-enable YouTube bilingual subtitles setting, same-tab next-video persistence, or popup bilingual subtitle switch.
- Subtitle style customization settings (font size, colors, opacity, or line order toggle).
- Non-English source caption tracks, YouTube Shorts, and embedded YouTube iframes.
