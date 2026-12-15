Status: ready_for_planning
# YouTube bilingual subtitles

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/6`

## Problem Statement

Users watching English YouTube videos want an Immersive Translate-style bilingual subtitle experience powered by their own OpenRouter key without paying tokens automatically on every video they open and without conflating video subtitles with webpage text translation (whose right-edge floating button is hidden in fullscreen and governed by page site rules). Today the extension can capture English YouTube captions and translate subtitle batches in the background, but has no in-player control, lookahead subtitle scheduler, or in-player bilingual subtitle overlay.

## Solution

Add manual English-to-target-language bilingual subtitles inside the YouTube watch player: a dedicated plain-TypeScript toggle button in `.ytp-right-controls` next to YouTube's native CC button (starting OFF and resetting to OFF on every video switch), a sliding-window lookahead scheduler that translates upcoming cues through the background `subtitle` mode with video title and preceding context and reprioritizes on seek, a Shadow DOM overlay mounted inside `.html5-video-player` showing English on top and the translation below across normal, theater, and fullscreen views while visually hiding native captions, webpage translation exclusions so page translation never collects or translates the injected UI, and matching rules in `docs/behavior.md` including the explicit `siteRules` carve-out.

## User Stories

1. As a YouTube viewer, I want a dedicated bilingual subtitles toggle button in the YouTube player control bar next to the native CC button that starts OFF and toggles bilingual subtitles ON or OFF manually, so that I can control subtitle translation in normal, theater, and fullscreen modes without spending OpenRouter tokens automatically.
2. As a YouTube viewer who blocks webpage translation on `www.youtube.com` (`siteRules['www.youtube.com'] === 'never'`) or has no OpenRouter API key configured yet, I want the player subtitle button to remain visible and work regardless of the `siteRules` setting, while clicking it without an API key opens the extension options page without sending any translation request, so that video subtitles work independently of webpage site rules while still enforcing the API key gate.
3. As a YouTube viewer switching videos in the same tab or reloading the extension, I want bilingual subtitles to reset to OFF, stop in-flight scheduling for the previous video, remove the overlay, and restore native caption visibility on video navigation or content script invalidation, so that switching videos never leaks stale subtitles or spends unexpected tokens.
4. As a YouTube viewer watching long videos or scrubbing the timeline, I want subtitle translation to translate ahead in a sliding forward window from the current playback time in small context-aware batches and to prioritize the new playback position while discarding stale unsubmitted queued batches after seeking, so that translations stay responsive without translating the entire video up front.
5. As a YouTube viewer, I want a Shadow DOM bilingual subtitle overlay inside `.html5-video-player` displaying the English original on top and the translated text below with responsive sizing across normal, theater, and fullscreen modes, respecting `targetLanguage` and `displayMode` live while visually hiding native YouTube captions without disabling the underlying caption stream, so that subtitles remain readable and clean across layouts and settings changes.
6. As a YouTube user who also uses webpage translation, I want webpage translation (floating button, `Alt+A`, popup, and hover) to skip the injected subtitle overlay and player button, all new UI text to be English in `utils/messages.ts`, and `docs/behavior.md` to document the YouTube subtitle behavior and `siteRules` exception, so that webpage and video translation coexist cleanly and product documentation stays accurate.

## Implementation Decisions

- **Player control bar toggle button (`www.youtube.com/watch`).**
  - Runs only in the top frame on `https://www.youtube.com` using plain TypeScript (no React on host pages).
  - On watch pages (`https://www.youtube.com/watch?v=<videoId>`), mount at most one dedicated toggle `<button type="button">` inside `.ytp-right-controls`, adjacent to YouTube's native CC button (`.ytp-subtitles-button`) when present (or inside `.ytp-right-controls` if the native CC button is absent). If `.ytp-right-controls` appears asynchronously after load or SPA navigation onto `/watch`, mount once it becomes available. Remove the button when navigating away from `/watch` or on content script invalidation, and remove any stale injected button before mounting so replacement content-script instances never leave duplicates.
  - Default state is OFF (`aria-pressed="false"`). Clicking toggles bilingual subtitles ON or OFF (`aria-pressed="true"` / `"false"`), stopping click event propagation so it does not trigger host player controls.
  - All new tooltips and accessible labels are English strings defined in `utils/messages.ts`:
    - Accessible label (`aria-label`): `"Bilingual subtitles"`.
    - Tooltip (`title`): `"Set your OpenRouter API key to start translating."` (existing `messages.noApiKeyPrompt`) when `hasApiKey` is `false`, `"Turn on bilingual subtitles"` when `hasApiKey` is `true` and OFF (and as the initial fallback before settings resolve or if the settings read fails), and `"Turn off bilingual subtitles"` when `hasApiKey` is `true` and ON, updating live as settings or toggle state change.
  - Keep existing extension manifest permissions (`storage`, `scripting`, `activeTab`) and host permissions (`https://openrouter.ai/*`) unchanged, and keep all content-script settings access strictly through the background page-settings channel (never reading extension storage or `apiKey` directly).

- **Site rules carve-out and API key gate.**
  - Explicit exception to `siteRules`: the YouTube player bilingual subtitle button is always shown on `www.youtube.com/watch` and translates when clicked even when `siteRules['www.youtube.com'] === 'never'`, and regardless of `floatingButtonEnabled`.
  - Setting `siteRules['www.youtube.com'] === 'always'` or having an active tab translation mark never auto-enables bilingual subtitles; bilingual subtitles start only on a manual click of the player button.
  - Page translation (`Alt+A`, popup, floating button) and hover translation on `www.youtube.com` continue following `siteRules` and `floatingButtonEnabled` unchanged.
  - API key gate: when `hasApiKey` is `false`, clicking the player button sends no translation request, keeps bilingual subtitles OFF (without requesting captions, mounting the overlay, or hiding native captions), and opens the extension options page via the background `openOptionsPage` channel.
  - If initial page settings have not finished loading when clicked, wait for that read; if the settings read fails, stay OFF and send no translation request. If `hasApiKey` changes to `false` live while bilingual subtitles are ON, immediately turn bilingual subtitles OFF, stop scheduling, remove the overlay, and restore native caption visibility so no translation request is ever sent without a key.

- **Manual triggering, same-tab SPA navigation reset, and invalidation cleanup.**
  - Share the top-frame YouTube caption bridge lifecycle; never register duplicate bridge responders or duplicate disconnect hooks.
  - When toggled ON with `hasApiKey === true`, request English captions through the caption bridge (`requestEnglishCaptions`). If toggled OFF, navigated away, or invalidated while caption loading is still pending, discard the late caption result without mounting the overlay, hiding native captions, or sending translations.
  - If `requestEnglishCaptions` returns `{ status: 'unavailable', ... }` or zero cues, revert cleanly to OFF without sending translation requests, mounting an active overlay, or keeping native captions hidden (no unavailable-caption notice UI is added in this scope).
  - Switching to a different video in the same tab (SPA navigation / `videoId` change, `yt-navigate-finish`, History API navigation, or back/forward navigation) always resets bilingual subtitles to OFF, stops in-flight lookahead scheduling for the previous video, discards late caption or translation replies, removes the overlay, and restores native caption visibility.
  - Content script invalidation (`ctx.signal` abort) performs full cleanup: resets to OFF, cancels pending work and timers, disconnects observers, detaches all DOM/video/window/settings listeners, removes the overlay and player button, and restores native caption visibility.

- **Lookahead translation scheduler.**
  - Once English cues are obtained for the active video, translate ahead in a sliding forward window anchored at `video.currentTime`: include the cue active at `video.currentTime` (`endMs > currentTimeMs`) and upcoming cues starting within the next 180 seconds (3 minutes), capped at 40 cues per lookahead window. Cues beyond this forward window are not requested until playback advances (`timeupdate`) or the user seeks (`seeked`).
  - Group untranslated cues within the window in playback order into batches of up to 20 cues (sending smaller remainder or short-window batches as-is). Do not re-request cues that are already translated, already queued, currently in flight, or whose batch has already failed within the current translation generation.
  - Keep follow-on batches queued locally rather than dispatching every batch in the window simultaneously so seeking can cancel stale unsubmitted work cleanly.
  - Route every batch through the background `subtitle` translation mode (`translateBatch` with `kind: 'subtitle'`), passing:
    - `title`: the current video's title (normalized from the watch page / document title),
    - `context`: up to 3 non-empty English cue texts immediately preceding the first cue of that batch (omitted when none precede the batch),
    - `paragraphs`: ordered `{ id, text }` entries for the cues in the batch.
  - On `seeked`, immediately discard all stale unsubmitted queued batches and reprioritize scheduling around the new `video.currentTime`, submitting the batch containing cues at/after the new playback time first.
  - Late replies from a turned-OFF session, a previous video, an invalidated script, or a superseded `targetLanguage`/`model` generation are discarded without updating the overlay.
  - If a translation batch fails, mark its cues as settled (failed) for the current translation generation so repeated `timeupdate` or `seeked` events do not trigger an automatic retry loop, keep the scheduler operational for subsequent untranslated cues without crashing or displaying retry UX (out of scope), and leave the English cue text visible for untranslated cues. Toggling OFF and back ON or changing `targetLanguage` or `model` starts a fresh generation.
  - When `targetLanguage` or `model` changes live via settings push while bilingual subtitles are ON, discard in-memory cue translations and unsubmitted queued batches for the active video, advance the translation generation so late replies for the old setting are ignored, keep English visible in the overlay, and re-schedule the lookahead window from `video.currentTime`.

- **Bilingual subtitle overlay and native CC handling.**
  - Mount one Shadow DOM overlay host element inside `.html5-video-player` using plain TypeScript (no React) so it renders reliably across normal, theater, and fullscreen player modes. Remove any stale overlay host before mounting.
  - Render active cues at `video.currentTime` (`startMs <= currentTimeMs && currentTimeMs < endMs`) near the bottom center of `.html5-video-player` without intercepting pointer events on the video (`pointer-events: none`), with a semi-transparent dark background, white text, and responsive font size that scales with `.html5-video-player` width across compact, normal, theater, and fullscreen sizes. Hide the subtitle box when no cue is active.
  - Insert cue text and translations using DOM text APIs only (never `innerHTML`).
  - Line order and `displayMode` contract (following existing `targetLanguage` default `zh-TW` and `displayMode` live when settings change, with no new translation requests on `displayMode` changes):
    - `bilingual`: render the **English original on top** and the **translated text below** once available; while a cue is still translating (pending), show the English original on top.
    - `translationOnly`: once a cue's translation is available, show only the translated text (hiding the English line); while a cue is still translating (pending), keep the English original visible so subtitles do not disappear while waiting.
  - Refresh displayed overlay text when `video` time advances (`timeupdate` / `seeked`), when translations for the active cue arrive, or when `displayMode` changes.
  - Native CC visual hiding: while bilingual subtitles are active, visually hide YouTube's native `.ytp-caption-window-container` inside `.html5-video-player` (whether already present or added while active) without turning off the player's underlying caption stream. Turning bilingual subtitles OFF, navigating to a new video, or content script invalidation cleanly removes the overlay, detaches listeners, and restores native `.ytp-caption-window-container` visibility without leaving extension attributes or hiding styles behind.

- **Coexistence with webpage translation.**
  - Exclude the injected bilingual subtitle overlay host and the injected YouTube player control bar button (and their descendants) from webpage paragraph collection and hover targeting so webpage translation via floating button, `Alt+A`, popup, or hover never collects, wraps, or translates them, and webpage restore does not break or remove them.
  - Selectors added to the shared exclusion list must remain valid CSS simple/compound selectors compatible with existing webpage display stylesheets.

- **Product rules (`docs/behavior.md`).**
  - Update `docs/behavior.md` to document:
    - The YouTube player control bar toggle button (default OFF, plain TypeScript, English labels/tooltips in `utils/messages.ts`: `"Bilingual subtitles"`, `"Turn on bilingual subtitles"`, `"Turn off bilingual subtitles"`, and `"Set your OpenRouter API key to start translating."`, API key gate opening options page without sending requests).
    - The Shadow DOM overlay inside `.html5-video-player`, English-on-top / translation-below layout, semi-transparent dark background with white responsive text, `bilingual` vs `translationOnly` (keeping English visible while pending) live settings behavior, and native `.ytp-caption-window-container` visual hiding and restoration without disabling the caption stream.
    - Lookahead translation scheduling (sliding ~3-minute / up-to-40-cue forward window from `video.currentTime`, batched up to 20 cues with video title and preceding context via background `subtitle` mode, `seeked` reprioritization and stale unsubmitted batch discard, and live `targetLanguage`/`model` re-translation).
    - Same-tab video navigation reset to OFF with full cleanup, content script invalidation cleanup, and coexistence exclusions with webpage translation.
    - The explicit `siteRules` carve-out (in both the YouTube bilingual subtitles section and the existing `Site rules` section so the rules do not contradict each other): the YouTube player subtitle button always shows and translates when clicked even when `www.youtube.com` is `never`, while page translation, hover translation, and the floating button continue following `siteRules` unchanged.

## Testing Decisions

- Test external, user-observable behavior only (button state/visibility/clicks, `siteRules` and API key gate enforcement, navigation and invalidation cleanup, lookahead window boundaries, batch payloads with video title and preceding context, `seeked` reprioritization and stale batch discard, Shadow DOM overlay rendering in `bilingual` and `translationOnly` modes including pending fallback, responsive sizing updates on player width changes, native `.ytp-caption-window-container` hiding and restoration, webpage paragraph/hover exclusion, and English `utils/messages.ts` definitions), never private helper structure or internal scheduling implementation details.
- Verify that `docs/behavior.md` accurately documents the YouTube bilingual subtitle behavior and `siteRules` carve-out, and that `pnpm verify` (`lint`, `compile`, `test`, `check:zip`) exits with code 0.
- Prior art: existing Vitest + jsdom suites in the repository covering the floating button, content script lifecycle and invalidation, paragraph collection exclusions, YouTube caption capture, and background translation service.
- No new end-to-end tests are planned (none were requested in the issue).
- Manual checks after merge:
  - **Owner:** Lester.
  - **Prerequisites:** Build and load the unpacked Chrome extension with a valid OpenRouter API key configured and `targetLanguage` set to `zh-TW`.
  - **Check & expected evidence:** Open YouTube videos with both manual English captions and auto-generated English captions, click the player control bar button next to CC, verify English appears on top and Traditional Chinese below across normal, theater, and fullscreen views, seek forward to confirm rapid lookahead translation, switch to another video to confirm reset to OFF, and toggle OFF to confirm native CC visibility restores. Record tested video URLs and pass/fail notes on the issue.

## Out of Scope

- Auto-enable YouTube bilingual subtitles setting or remembering ON state across video switches in the same tab.
- Popup bilingual subtitle toggle or reusing the right-edge webpage floating button for video subtitles.
- New Options page settings for subtitle font size, colors, background opacity, or line order.
- Right-side bilingual transcript / script panel.
- Advanced playback edge cases including ad playback auto-hide, control-bar clearance on `.ytp-autohide`, no-English-caption / `targetLanguage === 'en'` messaging, failed-batch retry UX, and already-open tab injection recovery (covered by the next issue in this chain).
