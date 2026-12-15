# Behavior

Lasting product rules for bilingual-web. When a change adds or modifies a rule, update this document in the same change.

## Settings

Settings types, defaults, and pure helpers live in `utils/settings-values.ts`. The background, popup, and options page use `utils/settings.ts` for storage; the content script uses the background's page-settings channel.

- **Storage:** `chrome.storage.local` only, under the key `settings`, readable only by trusted extension contexts (background, popup, and options). Settings never leave the user's machine except as the OpenRouter request itself.
- **Defaults:** a field that has never been saved reads as its default.
- **Save feedback:** on both pages, every setting change shows "Saved." next to its control for about 2 s after saving, or "Couldn't save. Try again." until the next change if saving fails. The API key shows this feedback only after Save; editing the key clears its previous feedback.

| Field | Type | Default | Meaning |
|---|---|---|---|
| `apiKey` | string | `""` (empty) | The user's own OpenRouter API key. |
| `model` | string | `openai/gpt-6-luna` | OpenRouter model id used for translation. |
| `targetLanguage` | BCP 47 code | `zh-TW` | Language that pages are translated into. |
| `displayMode` | `bilingual` \| `translationOnly` | `bilingual` | Whether a translated page shows originals with their translations, or translations only. See Display modes. |
| `translationStyle` | `none` \| `grey` \| `dashedUnderline` | `none` | How translations look. See Translation styles. |
| `hoverEnabled` | boolean | `true` | Whether holding the hover modifier over a paragraph translates it. See Hover translation. |
| `floatingButtonEnabled` | boolean | `true` | Show the floating translate button on pages. Changed from the options page or popup. |
| `floatingButtonTop` | number in `[0, 1]` | `0.5` | Button centre as a fraction of viewport height, shared by all sites. Not shown in the options page or popup. |
| `hoverModifier` | `shift` \| `alt` \| `ctrl` | `shift` | The key that triggers hover translation. See Hover translation. |
| `translateRegions` | object with boolean `header`, `footer`, `navigation`, `sidebar` | all `false` | Page-level regions to include in page translation; changes apply at the next page run. See Page regions. |
| `siteRules` | map of hostname to `always` \| `never` | `{}` (empty) | Per-site rules. A hostname with no entry follows the default. See Site rules. |

## Settings access

- On every background service-worker start, the extension restricts `chrome.storage.local` to `TRUSTED_CONTEXTS`: only the background, popup, and options page may read it. Content-script storage reads fail or return nothing. A restriction failure is logged to the background console without stopping the remaining background startup.
- The content script sends `openOptionsPage` to the background to open setup; only the background calls `runtime.openOptionsPage()`.
- The API key is stored unencrypted in the local Chrome profile. This is an accepted risk for a client-only extension: the options page advises setting a credit limit on the key at OpenRouter to limit the cost of a leak.
- The content script never writes extension storage directly. Its page-originated settings write sends `{ type: 'saveFloatingButtonTop', top }` to the background, which ignores non-finite/non-number values, clamps finite values to `[0, 1]`, and saves only `floatingButtonTop`. The normal settings push delivers the new position to every open tab.
- The content script receives only `PageSettings`: all settings except `apiKey`, plus a boolean `hasApiKey`. It never receives the key and never reads extension storage.
- The background answers page-settings requests and pushes fresh page settings to every open tab whenever settings change. Popup and options saves apply live without reloading pages, including the key being set or cleared, language, model, display, hover, site-rule settings, `floatingButtonEnabled`, `floatingButtonTop`, and `translateRegions`. A site's rule in effect still changes only on the next page load; `translateRegions` takes effect at the next page translation run, not on translations already shown.
- An unanswered page-settings request (rejected or invalid reply) is retried once. If both attempts fail, the page follows the default site rule and toggle and hover send nothing.
- The top-frame content script asks the background to read, set, or clear its tab's translation mark. The background takes the tab and hostname from the sending document. Like page-settings requests, an unanswered or invalid mark reply is retried once. If both reads fail, the page follows its site rule without resuming; if both attempts to set or clear fail, the toggle's result on the current page stands.

## Target language choices

The options page offers a fixed list, each shown as its name followed by its code (for example "Traditional Chinese (Taiwan) (zh-TW)"). The stored value is the BCP 47 code. The default is `zh-TW`.

| Code | Shown as |
|---|---|
| `zh-TW` | Traditional Chinese (Taiwan) |
| `zh-CN` | Simplified Chinese (China) |
| `en` | English |
| `ja` | Japanese |
| `ko` | Korean |
| `es` | Spanish |
| `fr` | French |
| `de` | German |

## Model choice

- The options page loads the model list from OpenRouter's public endpoint `https://openrouter.ai/api/v1/models`.
- Typing in the model dropdown filters the list by case-insensitive substring of the model id or name.
- If the list fails to load (network error or non-OK response), the dropdown still shows the saved (or default) model, the saved model is unchanged, and the page shows "Couldn't load the model list. Your saved model is kept."

## API key gate

- The options page saves the key with surrounding whitespace trimmed.
- An API key counts as set only when it is non-empty after trimming whitespace (`hasApiKey`).
- While no key is set, the popup shows "Set your OpenRouter API key to start translating." with an "Open settings" link to the options page, and offers no translate action.
- Every translate path checks whether a key is set before sending any request; no request is sent without a key. Trusted contexts use the `hasApiKey` helper; pages use only the `PageSettings.hasApiKey` flag from the background.
- With no key, the floating button still shows and opens the options page instead of translating. Its tooltip reads "Set your OpenRouter API key to start translating."
- The popup always shows a "Settings" link to the options page.
- The popup always shows the extension's version as `v<version>` next to the "Settings" link in its footer. The value is the manifest version, which WXT takes from `package.json`, so it matches `chrome://extensions`.

## Extension surfaces

- The popup and options pages use React. The content script is plain TypeScript and adds no UI framework to host pages.
- Permissions: `storage` for local settings and session-only tab translation marks, and the unchanged host permission `https://openrouter.ai/*` for background translation requests; `scripting` to inject the content script on demand; `activeTab` to grant access to the active tab after the user opens the popup or invokes the keyboard command. The new `scripting` and `activeTab` permissions add no install-time warning and do not broaden host permissions.
- The content script runs on `http://*/*` and `https://*/*` at `document_idle`, so Chrome's install prompt warns that the extension can read and change data on all websites. Content scripts never call OpenRouter; the background service worker sends every request.
- Opening the popup, clicking its translate button, or pressing `Alt+A` can inject `content-scripts/content.js` on demand into a tab opened before an install, update, or extension reload; no page reload is needed. Injection is only attempted when the active tab's first message rejects or returns an invalid page status. The retry policy is described in Toggle below; it does not inject into every open tab.
- On `https://www.youtube.com/*`, a separate top-frame `MAIN` script starts at `document_start` without new install-time or host permissions. Invalidation of the isolated script disconnects both sides of caption capture. On-demand isolated script injection restores webpage translation and the watch-page button, not the early hook. A trusted subtitle activation can separately recover the missing bridge as described in [YouTube bilingual subtitles](#youtube-bilingual-subtitles). Direct caption requests do not inject scripts.
- Only one isolated content script instance stays live in a tab. WXT's `ContentScriptContext` invalidates the older instance when a newer one starts. Invalidation restores the page (every translation, error, spinner, wrapper, extension attribute, and stylesheet), disconnects observers, cancels timers, and removes runtime-message, settings-push, keyboard, and pointer listeners, including the floating button and its listeners. Work already in flight, including settings reads, automatic translation startup (from `always` or a tab mark), hover, and batch replies, starts nothing and inserts nothing afterwards. Accepted page-message requests settle as unavailable immediately on invalidation, without waiting for their pending settings read or toggle.
- One-time upgrade limit: the version shipped before this invalidation cleanup keeps its old translations and listeners once after upgrading to this version; reload that tab to clear them. Later updates clean up on their own when the new instance starts.

## YouTube English caption capture

- Only top-frame `https://www.youtube.com/watch?v=<videoId>` pages capture captions. Other top-frame YouTube pages, including Shorts, report `unsupported-page` with a null video ID. Embedded frames have no responder.
- The early script observes the player's own authenticated `fetch` and `XMLHttpRequest` responses at `/api/timedtext` without consuming the player's body. It keeps the latest successful (2xx) English `json3` object with an `events` array in memory per active video, kind and case-insensitive language code, even before the isolated script starts at `document_idle`. Empty or malformed bodies, mismatched `v`, non-English `lang` and translated `tlang` requests are ignored. A case-insensitive `kind=asr` means automatic captions; otherwise the payload is manual. Capture never fetches a track URL itself, requests translation or accesses extension storage.
- On demand, inspect the active player's source tracks. Prefer manual English over ASR English, and within each group prefer exact `en` over `en-*`. Never substitute a different variant or kind. Reuse a matching buffer or ask the player to select the track and wait up to five seconds for its response.
- Parsing drops empty events and normalizes whitespace and line breaks. Manual cues keep their natural boundaries, start times and durations. ASR joins adjacent fragments until terminal punctuation (`.`, `?`, `!`), a speech pause of at least 800 ms, or adding the next fragment would exceed 120 characters or 8 seconds. Keep all words, including in an oversized single fragment. Preserve monotonic start times and use the last merged fragment's end, trimming overlap with the next sentence.
- Every `yt-navigate-finish` clears raw payloads, parsed cues and the selected track, even if the watch ID is unchanged. History API and back/forward navigation also reset capture as soon as the video ID changes or the tab leaves the watch page. Pending requests abort; late responses from the old visit are discarded even after returning to the same video. Invalidation also cancels timers, removes listeners and restores or deactivates the network and history hooks.

### Caption trigger

From the YouTube page, send a same-window, same-origin `window.postMessage` request. This DevTools example logs one matching response; run it with either action:

```js
function captions(action) {
  const source = 'bilingual-web-youtube-captions';
  const requestId = crypto.randomUUID();
  function receive(event) {
    if (event.source !== window || event.origin !== location.origin) return;
    const data = event.data;
    if (data?.source !== source || data.kind !== 'response' ||
        data.requestId !== requestId || data.action !== action) return;
    window.removeEventListener('message', receive);
    console.log(data.result);
  }
  window.addEventListener('message', receive);
  window.postMessage({ source, kind: 'request', requestId, action }, location.origin);
}
captions('requestEnglishCaptions');
```

The response echoes the string `requestId`, `source` and `action` with `kind: 'response'` and a `result`. The isolated script's programmatic controller exposes the same two actions:

- `requestEnglishCaptions` returns `{ status: 'ready', videoId, track, cues }` or `{ status: 'unavailable', videoId, reason }`. Reasons are `unsupported-page`, `player-unavailable` (missing bridge or unavailable player controls), `no-english-track`, `timeout` and `aborted`.
- `getCaptionState` returns `{ videoId, hasBufferedPayload, track, cues }` without selecting a track or starting a load. The flag covers any buffered English payload; the last parsed `track` is `{ languageCode, kind }` with kind `manual` or `asr`. Each cue is `{ startMs, endMs, text }`. After reset, the flag is false, track is null and cues are empty.

## YouTube bilingual subtitles

- On top-frame `https://www.youtube.com/watch?v=<videoId>` pages, a plain TypeScript button appears in `.ytp-right-controls` next to native CC when present. It starts OFF. Only a trusted user click (including keyboard activation) enables subtitles, never a scripted click, an `always` rule or a tab translation mark. This button is an exception to `siteRules`: it remains available and translates on click even when `www.youtube.com` is set to `never` or the floating button is disabled.
- The English accessible label is "Bilingual subtitles". The tooltips are "Turn on bilingual subtitles" (OFF or settings unknown), "Turn off bilingual subtitles" (ON), and "Set your OpenRouter API key to start translating." (no key), all in `utils/messages.ts`. Clicks wait for page settings. A failed read leaves subtitles OFF; a missing key opens options through the background without requesting captions or translation. Removing the key turns subtitles OFF.
- After the key check, a target of `en` skips capture and translation and shows "Target language is already English." Switching to `en` while ON stops subtitles immediately and shows the same notice without sending another request. The background checks the subtitle target on receipt and again as each network slot opens. If it is English, skip OpenRouter and cache writes and leave the original English visible. This covers queued lookahead and Retry batches even before the tab receives the settings update.
- For other targets, the button calls `requestEnglishCaptions` on the shared bridge. If no MAIN script confirms inspection before the one-second timeout, ask the background once to inject `content-scripts/youtube.js` in `MAIN`, targeting the sender's exact document with `documentIds: [sender.documentId]`. Require a sender tab ID, frame 0, a non-empty document ID, origin `https://www.youtube.com` and an active document lifecycle when provided. Reject missing IDs and never fall back to the tab’s current frame if the document has gone away. Concurrent requests share one injection per document, not across reloads in the same tab. Do not stack MAIN hooks. If startup fails, remove the bridge registration and roll back partial hooks so a later activation can try again. After the early loading phase, install hooks only when a live isolated controller confirms ownership synchronously, so a delayed injection cannot leave hooks behind after invalidation. Ignore an older disconnect when another controller is active. On success retry capture once if the same activation, player, video and content script are still current. Never inject again for a confirmed inspection.
- A player with controls but no video, injection failure (including rejected messaging), `player-unavailable` or `timeout` shows "Reload this YouTube tab to enable bilingual subtitles." An aborted or unsupported request stops silently. A missing English track or no displayable cues shows "No English captions available for this video." Ignore cues whose end time is at or before their start time. All these outcomes leave the button OFF, native CC unhidden and send no translation request.
- Notices use a separate pointer-transparent Shadow DOM status pill inside the player and temporarily replace the tooltip. Restore the normal title after five seconds or immediately on the next click, navigation, player replacement, invalidation, key removal or target change. Notices remain visible during ads.
- With displayable cues, starting at the current playback time, schedule the active and upcoming cues within 180 seconds, up to 40 cues. Send up to 20 at a time through background `translateBatch` in `subtitle` mode with the video title and up to three preceding nonblank English lines as context. Advance the window on `timeupdate`. On `seeked`, discard unsent work and prioritize the new playback position. If a batch for that position is still pending, wait before submitting its follow-on work, but do not delay newly active speech behind a longer overlapping cue. Never automatically resubmit in-flight, translated or failed cues. Changing `targetLanguage` (default `zh-TW`) or `model`, or toggling OFF and back ON, starts fresh and ignores old replies.
- A pointer-transparent Shadow DOM overlay inside `.html5-video-player` shows active cues near bottom center in normal, theater and fullscreen views. White text scales with player width on a translucent dark background. In `bilingual`, English appears above the translation. In `translationOnly`, the translation replaces English as soon as it arrives. Both modes retain English for pending or failed cues. Mode changes redraw immediately without another request. Hide the box between cues. Visually hide native `.ytp-caption-window-container` during active main playback without disabling the caption stream.
- While `.html5-video-player.ad-showing` is present, including at mount, keep the toggle ON but hide the whole overlay including errors, leave native CC unhidden and pause lookahead (including seeks, settings resets and follow-on batches). On removal immediately restore the overlay, error state and native CC hiding, redraw and resume from current playback time. OFF still cleans up during ads.
- Position subtitles, errors and notices 88 px above the player bottom when controls are visible and 12 px above it with `.ytp-autohide`. Animate changes over 180 ms unless reduced motion is requested.
- For all six [Errors](#errors), failed batches write nothing to cache. Keep playing and displaying English in either mode. A missing ID in a successful reply fails just that cue as `badResponse`; keep returned translations. Show the latest English failure message and "Retry" in a polite status bar inside the overlay. Only the bar accepts pointer input; Retry clicks never propagate to the player. Only trusted user activation may retry, never a scripted click. Both notices and errors use `role="status"`, `aria-live="polite"` and DOM text APIs (see [UI text](#ui-text)).
- Retry only the currently failed cues, in playback order, with the same subtitle batching, title and context rules. Disable Retry until all retry batches settle. Render each success immediately. Continue normal lookahead; merge concurrent failures and failed retries, keeping the latest message even when other batches succeed. Re-enable Retry for remaining failures or remove the bar when none remain. Session teardown or target/model changes clear errors and discard late retries.
- Turning OFF, losing the overlay, replacing the watch player or its video element, switching videos in the same tab or leaving the watch page stops scheduling, ignores late captions and translations, removes the overlay and restores native CC visibility. Navigation resets the toggle to OFF; leaving the watch page also removes it. Content script invalidation performs the same cleanup and detaches listeners and observers.
- Page translation (floating button, `Alt+A`, popup and hover) skips the player button, subtitle overlay, notice and all their descendants. Restoring webpage text leaves them intact. Remove stale and cloned subtitle UI on mount, navigation and invalidation.

## Background translation modes

- `translateBatch` defaults to `kind: 'page'` (see Prompt below). It ignores `context` in page mode. With `kind: 'subtitle'`, `title` is the video title and `paragraphs` holds ordered subtitle cues with IDs and text.
- The subtitle prompt asks the model to detect the source language and translate spoken captions naturally and concisely for on-screen readability. It names the target language and, for `zh-TW` only, requests Traditional Chinese with Taiwan vocabulary and punctuation (，。「」). It omits the webpage link and emoji marker rules (`<aN>`, `<eN/>`) and line-break rules.
- The video title and optional nonblank preceding lines (`context`) guide terminology and pronouns only. Neither is translated or returned. Only cues go into the numbered JSON array; the reply must contain exactly one JSON string per cue, in order, in a single array. Markdown fences are accepted. The service returns translations by cue ID.
- Both modes use the same background key gate and typed failures (see Errors). A missing or blank key fails as `invalidKey` before any request. Content scripts receive translations or a failure, never the stored key.

## Page translation

### Toggle

- One toggle translates the page or, when it is translated, restores the original. It is triggered by the keyboard command (suggested key `Alt+A`, rebindable at `chrome://extensions/shortcuts`), the popup's button, or the floating translate button.
- The command sends the toggle to the active tab's content script. If that send, the popup's status request, or its toggle rejects or returns an invalid page status, the extension injects the content script into that tab and retries once. The injected script reads settings and applies hover, site rules, and tab-mark resume exactly as on a newly loaded page.
- After injection the retry first asks `getPageStatus`, which waits for the script to read settings and start any automatic translation. A pending toggle is sent only when that status is `original`; a page already reporting `translated` from an `always` rule or a tab mark is not toggled back to the original.
- Concurrent requests in one extension context share one in-flight injection per tab; popup/command races across contexts follow the single-live-instance and invalidation cleanup rules in Extension surfaces. A normally responding tab is never injected again. If Chrome rejects injection (`chrome://` pages, the Web Store), or the retry fails or returns an invalid status, the page remains unavailable: the command does nothing and the popup still shows "Not available on this page."
- Popup button (shown only while a key is set): on open it asks the active tab's content script for its state and reads "Translate page" when the page shows the original, or "Show original" when it is translated. A click sends the same toggle as `Alt+A` and the label follows the returned state. Only when injection is rejected or no valid content-script status is returned after the one injection and retry above, the button is disabled and the popup shows "Not available on this page."
- Key gate: the toggle checks `hasApiKey` first. With no key it does nothing and sends no request.

### Keeping a tab translated

- When the reader turns on page translation, the top frame marks the tab with its `location.hostname`. The background keeps one mark per tab in `chrome.storage.session`, inaccessible to content scripts. It survives the background service worker sleeping and is never saved in local storage or `siteRules`.
- The next page loaded in the same tab on that exact hostname, including a reload, resumes translation automatically. There is no matching across subdomains: `www.example.com` and `example.com` are different hostnames. Other tabs, even ones opened from this tab, do not inherit the mark.
- Resume follows every page-translation rule for an `always` start, including the key gate: with no API key, nothing is sent and the page stays original. A `never` rule also prevents resuming and leaves a matching mark in place. A toggle that does not reach the translated state, hover-only translation, and either automatic start do not set the mark.
- Showing the original clears the mark. It also clears when a newly started top-frame content script checks the mark on a different hostname, when the tab closes, when the browser restarts, or when the extension is reloaded, updated, or disabled. Clearing the mark does not change any site rule: an `always` site can still translate automatically on a later load.
- Only a newly started top-frame content script on a shown page checks its tab's mark. A prerendered page waits until it is shown and cannot clear the mark in the background. Invalidation, unloading, and navigation itself do not clear the mark; a page where the content script does not run, such as `chrome://` pages, neither reads nor clears it. A page restored from the browser's back/forward cache keeps the state it had when it was left rather than checking the mark again.

### Floating button

- With `floatingButtonEnabled` on (the default), every HTTP/HTTPS page shows one 40 px round translate button at the right edge, at the global `floatingButtonTop` centre fraction (default `0.5`), in the top frame only (never inside iframes). It uses the Lucide languages SVG icon under the ISC license and follows the preferred light/dark colour scheme.
- The vertical offset is applied to a positioned wrapper inside the shadow root: `floatingButtonTop × innerHeight − 20`, clamped to keep the whole 40 px button inside the window (top `0` if the window is shorter than 40 px). Settings pushes and window resizes recompute it, preserving the relative height across sites and reloads.
- Idle, half of the button sits off the right edge (`translateX(50%)`). It slides fully into view when the pointer comes within 48 px of the visible half, on hover, or on keyboard focus, and slides back afterwards. Proximity uses the layout viewport excluding scrollbars and clears when the pointer leaves the document or the window loses focus. The transition is 150 ms, disabled under `prefers-reduced-motion: reduce`. Only the button itself receives pointer events; there is no overlay blocking nearby page content.
- The options page has a "Floating button" card after Hover translation. It and the popup (while a key is set, between Translation style and This site) offer "Show floating translate button" with help and the usual "Saved." feedback. The switch applies immediately to every open tab without reloading.
- The button is hidden when the site rule in effect is `never` or the document is in fullscreen, and returns when fullscreen ends. It is not shown before settings are read, or when the read fails.
- Clicking it runs the same page toggle as `Alt+A`; a second click restores. While a toggle is pending another click is ignored. Its click and pointer events do not bubble to host page listeners.
- Pointer dragging moves the button vertically along the right edge; horizontal motion is ignored. A gesture becomes a drag only after moving more than 4 px vertically from its start, so a press with negligible motion remains a normal click. Pointer capture keeps the gesture on the button, and the button stays fully slid in during dragging. Movement follows the pointer's vertical delta from the starting position and clamps the whole button inside the window.
- Releasing a drag suppresses the following pointer click (no page toggle) and saves the centre fraction globally as `floatingButtonTop` through `saveFloatingButtonTop`. It survives reloads and browser restarts and reaches every site and open tab. A settings push received during a gesture is applied after it ends. Cancelling a gesture, losing pointer capture, or hiding the button mid-gesture cancels without saving and applies the latest deferred position. Enter and Space still toggle; there is no keyboard repositioning.
- With no API key, clicking the button opens the options page through the background without a translation request. Its tooltip is "Set your OpenRouter API key to start translating."; setting or clearing a key updates it live.
- A green check badge means the whole page is in the translated state, including a manual toggle, an `always` start, or a tab-mark resume. Hover-only translations show no badge. There is no progress or error indicator on the button.
- The native button is keyboard reachable and activates with Enter or Space, with a visible focus ring, accessible name "Translate page", and `aria-pressed` reflecting the translated state. Its tooltip reads "Translate page" or "Show original".
- The host lives directly under `document.documentElement`, outside `body`, in a closed shadow root with pinned host styles. Page CSS cannot change its look; it changes no root attributes or page styles. Restore leaves it in place and preserves the original body markup.
- Invalidation removes the control and its listeners. A replacement instance removes any stale host before mounting, leaving exactly one button.

### Viewport gating

- Translating does not send every paragraph at once. Each collected paragraph is watched with an `IntersectionObserver` using root margin `200px 0px 100% 0px`: read ahead one viewport height below the visible area and 200 px above it. In Chrome, the bottom read-ahead follows the current viewport height, including after a resize. This gives requests time to finish before text scrolls into view, at the cost of translating some text the reader never reaches. Root margin does not extend an article's own inner `overflow` scroll container, so those articles get no read-ahead (the previous 200 px margin did not apply there either).
- Only a paragraph reported intersecting goes through the target-language skip and on to a batch. Each paragraph is sent at most once per translation run, except changed X unit text (post text or article blocks), even if it scrolls out and back in. A segmented X post is registered and observed once; when it qualifies, each segment with own text goes into the batcher separately.
- Paragraphs that become visible close together share a request: pending paragraphs are flushed 100 ms after the last one arrives, or immediately once they fill a batch (see Batches and concurrency).
- Restore stops watching the viewport and drops paragraphs still waiting to be flushed; a later translate watches every paragraph again.

### Dynamic content

- While the page is translated, a `MutationObserver` on `document.body` picks up content added later (infinite scroll, SPA navigation). It is not active while the page shows the original.
- Added subtrees go through the same paragraph rules (tag list, own text, exclusions), the site-content filter (see Site content) or, on unlisted sites and X runs in fallback, the page-region skip from the run's snapshot, and the same viewport gating and target-language skip as the initial page. A paragraph already watched is not watched twice.
- The extension's own inserted translations, errors, spinners, and X post copies are never collected, so inserting or updating them does not retrigger collection.
- On X hosts only, a session-scoped observer also watches changed X unit text (post bodies, article titles, and outermost eligible article body blocks; see Site content) in handled paragraphs (page and hover translations alike). A new own-text value replaces the old translation through the normal request path, without waiting for another viewport entry. When X replaces a post's text (for example, Show more), the old copy, post mark, and every segment's pending work are discarded. The new text is collected and segmented again; a single new paragraph goes back to the regular path. If X re-renders the same text and detaches an active copy, the copy is reattached without another request. The copy's own insertions, updates, and cleanup do not trigger re-translation. If X changes the text before first viewport entry, the request uses the current text, not the registration snapshot. Other sites never re-translate text changes in handled paragraphs; clocks, counters, and prices do not trigger new requests.
- Restore stops the `MutationObserver` together with the viewport observer, so content added after restore is ignored.

### Batches and concurrency

- Paragraphs to translate are grouped, in the order they become visible, into batches of at most 20 paragraphs and at most 2,000 characters of sent source text, including inline markers. A single paragraph longer than 2,000 characters is sent alone.
- Each batch with cache misses sends one OpenRouter request. Page and subtitle batches share a single background limit of 4 requests across all tabs. Queued batches start as earlier ones settle, including failures. Fully cached batches bypass the limiter.
- A failed batch shows an inline error on its own paragraphs only (see Errors) and frees its slot; other batches still insert their translations.

### Pending spinner

- A paragraph handed to the batcher that still has no translation or inline error after 300 ms shows a small spinner. A segmented X post has one timer per sent segment; the spinner appears inside the copy at that segment's result position. The timer includes the 100 ms batch debounce. A result reaching the page before then cancels the timer, so fast results do not flash a spinner.
- This applies to page toggle, an `always` site rule, content added later, hover translation, and Retry. The injected stylesheet is present for all of these paths.
- The rule is per batch result: a fully cached batch answers quickly and shows no spinner; a cached paragraph sharing a batch with cache misses arrives with that batch and may show one. Batching and caching are unchanged.
- The spinner is an empty `span` with `display: block`, `data-bilingual-web-pending`, and `aria-hidden="true"`, appended where its translation or inline error will appear: as the last child of the paragraph or of the segment group inside an X post copy. The result removes the spinner before inserting its translation or error; a translation returned unchanged removes the spinner without inserting anything (see Insertion and restore).
- A CSS-only ring about `1em` tall and wide uses the paragraph's `currentColor` at opacity `0.4`. With `prefers-reduced-motion: reduce`, a static "…" replaces the ring and no animation runs. Both visuals use CSS pseudo-elements, not text nodes; the spinner is hidden from assistive technology.
- Timers and spinner references live only in memory. Pending marks are excluded from paragraph collection and hover targeting; inserting one never queues new content or adds text to a request.
- Translation-only mode keeps the original visible while the spinner shows, except inside a segmented X post copy, where the spinner takes the place of that segment's original.
- On Retry the existing error stays with its button disabled for up to 300 ms; then the spinner replaces it if the request is still pending. A fast result replaces the error directly; otherwise the translation or fresh error replaces the spinner. A translation returned unchanged clears the error or spinner without a replacement (see Retry).
- Restore cancels every pending timer and removes every spinner. A result arriving after restore inserts nothing.

### Translation cache

- The background Translation service owns the cache. It lives in IndexedDB at the extension origin (database `bilingual-web`, store `translations`), so it survives page reloads and browser restarts and never touches the host page's storage.
- Page mode keeps the original SHA-256 key over source text, model, and target language. Subtitle mode includes the mode in its SHA-256 key, so identical text never hits the other mode's entries. Switching model or target language gets fresh translations.
- Repeated subtitle cues reuse translations across videos and preceding contexts. Neither the title nor preceding lines are cached or used as keys.
- The service looks up each paragraph or cue before sending a batch. It sends only misses, with the current title and any subtitle context, then combines hits and fresh translations by ID. A fully cached batch sends no request and takes no concurrency slot.
- Translations from a successful request are written after that batch. A failed batch writes nothing.
- If the cache cannot be read or written, translation still works: a read failure counts as all misses, a write failure is ignored, and a failed or closed connection is reopened on next use.
- Paragraphs with displayed line breaks now carry those breaks in their source text, so they miss the previous whitespace-collapsed cache entries once and are translated afresh. Existing cache entries are not cleared or migrated.
- Paragraphs with links or emoji images now carry numbered markers in their source text, so they miss old unmarked cache entries once and are translated afresh. Existing entries are not cleared or migrated.
- Segmented X posts look up each sent segment separately, preserving its marker IDs. Segment texts miss the old whole-post entries once; after a rebuild, segment requests with the same source text and markers reuse their cached translations. Existing entries are not cleared or migrated.
- No eviction and no UI in v1.

### Paragraphs

- Paragraphs are collected under `document.body`, restricted by the built-in site list where one applies (see Site content); on unlisted sites and X runs in fallback, page-level regions are skipped during a page run (see Page regions). `<head>` is never walked.
- A paragraph is an element from the fixed tag list `p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, td, th, figcaption, div, details, summary, figure, section, article, ul, ol, dl, table, caption` whose own text is non-empty after trimming. The list is fixed, not computed `display`. For X-specific collection, each post body, article read-view title, and outermost eligible article body block is instead one paragraph unit (see Site content); all nested block-tag wrappers are inline content of that unit, not separate paragraphs. At request time an eligible post unit splits into segments at blank-line runs outside link markers. Single line breaks and each segment's inline marker IDs are kept. A segment with only markers or emoji is displayed with its original content but is not sent.
- Own text is the element's text nodes and inline descendants (`a`, `em`, `span`, …), excluding nested block-tag children and excluded contexts (each contributes a separating space). Displayed line breaks are kept as `\n`: every `<br>`, and newlines in text nodes whose parent's computed `white-space` is `pre`, `pre-wrap`, `pre-line`, or `break-spaces`. Ordinary HTML source newlines that the page collapses become spaces. Within each line, whitespace is collapsed to one space and trimmed; blank lines and the number of line breaks are preserved, with leading and trailing empty lines trimmed. Nested listed elements, including structural containers, are paragraph boundaries even when wrapped in an inline element: their text is never merged into an enclosing paragraph. Inside an X unit, nested elements instead belong to that post-text or article-block paragraph.
- Excluded: anything inside `code`, `pre`, `script`, `style`, `.notranslate`, `[translate="no"]` (except on `<html>` or `<body>`), `input`, `textarea`, `select`, `[contenteditable]` (any value except `false`), and the extension's own inserted nodes. An element that itself matches is not collected, and excluded inline text (for example inline `code`) is left out of the surrounding paragraph's source text. A nested `translate="yes"` does not override an exclusion. `.notranslate` on `<html>` or `<body>` still excludes the entire page.
- Each `a[href]` with non-empty own text is recorded in document order and wrapped as `<aN>…</aN>` in the sent source (for example `<a1>read the report</a1>`). Excluded or skipped links are not items. Paragraphs without items keep their existing source text. Language detection uses unmarked `plainText`, not markers.
- Inline `img` elements whose trimmed `alt` is only emoji (`/^(?:\p{RGI_Emoji}|\p{Extended_Pictographic})+$/v`) are recorded as emoji items and replaced by `<eN/>`, numbered separately from links in document order. This includes a bare `❤`, but not digits, `#`, words, icons, or avatars. Emoji inside links are marked inside the link markers. `plainText` substitutes each emoji's `alt`; paragraph eligibility ignores markers and emoji images, so emoji-only paragraphs are not collected. Other images contribute nothing.
- Link text is verbatim when trimmed text is an @mention, #hashtag (including `＃`), or $cashtag followed only by Unicode letters, digits, or `_`; a whitespace-free URL (`http://`, `https://`, `www.`, or `domain.tld[/…]`, including truncated displays such as `github.com/foo…` and `example.com…`); or equals the link's literal or resolved `href`.

### Site content

- A built-in, storage-free list in code defines which content page translation collects on specific sites; it is not a setting and is not user-editable. Its only entry is X: `x.com`, `twitter.com`, and their subdomains (for example `mobile.x.com` and `www.twitter.com`). Matching requires the exact hostname or a `.` before the host suffix; lookalikes such as `notx.com` and `x.com.example.org` do not match.
- On those hosts, each `[dir="auto"][lang]` element inside an `article` is collected as one post unit: main posts, replies, and quoted post text. The older `[data-testid="tweetText"]` markup still works. No X selector relies on styling classes. Inline descendants, including X's `div` wrappers around mentions, belong to that unit in document order; mention and URL markers stay in their sentence positions. A post with two or more segments separated by blank lines sends each segment with own text as its own paragraph. A single-paragraph post, or a post with a non-whitespace bare text child that CSS cannot hide, keeps one translation for the unit. X-specific collection does not register or send names, handles, timestamps, counts, or interface labels outside post text. Hover over any part of a post, including a mention, targets the whole post text. The X unit overrides the block-tag and own-text rules only; exclusions such as inline `code` still apply. Children added into an existing empty post register the enclosing unit once.
- X Article read views are collected on both `x.com/<user>/status/<id>` and `x.com/<user>/article/<id>`. The `[data-article-part="title"]` is a unit only when it shares a parent with `[data-article-part="body"]` in the read view, so a timeline preview title without a body is not collected. Within `[data-article-body-html]`, each `p`, `h1`–`h6`, `li`, and `blockquote` is a unit unless it is nested inside one of those blocks. For example, a paragraph in a list item or quote translates as part of that enclosing unit. Inline wrappers, mentions, and URLs belong to their enclosing unit. Code blocks, cover images, inline images, the byline, and surrounding interface text are not collected. The older markup still works: inside `[data-testid="twitterArticleReadView"]`, `[data-testid="twitter-article-title"]` and each `[data-testid="longformRichTextComponent"] [data-block="true"]:not(section)` are separate units. Blocks translate progressively as they reach the viewport, like posts.
- This applies to the page toggle (popup, keyboard command, and floating button), an `always` site rule, and content added later. Except in fallback, the X selector alone decides what is eligible: `translateRegions` is ignored, so an X unit in a disabled sidebar is collected and non-unit text in an enabled header is not. Sites outside the list keep their existing collection and page-region rules.
- If no element under `document.body` has matched the X selector in the first 5 seconds of a page run, that run switches once to generic collection: fixed paragraph tags, the original `translateRegions` snapshot, viewport gating, and collection of content added later. Any match, even an empty unit or one later removed, keeps the run on the X rule. A run in fallback never switches back. This changes only page collection: hover, changed-text re-translation, and display unit marking still use the X rules. Restore cancels any pending switch; the next run decides afresh.
- On X hosts, buttons inside new post text (including "Show more"), the old `[data-testid="tweet-text-show-more-link"]` control, and their descendants are excluded from X-specific collection, including content added later, and from hover targeting. Their text is left out of surrounding paragraphs, and the controls stay visible in translation-only mode and when a segmented copy is shown in bilingual mode. Other hosts do not apply this exclusion.
- When a handled paragraph matching or inside an X unit (post body, article read-view title, or outermost eligible body block) changes its own text, the session removes its old translation, spinner, error, and any segmented copy immediately and requests the new text through the normal path. If generic fallback handled parts of that unit separately, the refreshed unit replaces their translations and cancels their pending results. This covers page translations, including `always`, and hover-only translations, as well as pending, unchanged, failed, and target-language-skipped paragraphs. The same target-language check, batcher, cache, 300 ms spinner, inline error with Retry, and identical-result rule apply. Show more controls and extension insertions/wrappers are excluded from own text, so their mutations alone do not re-translate.
- A changed paragraph in translation-only mode is unmarked and only its own original-text wrappers are unwrapped: the expanded original stays visible until its replacement translation arrives. Old request ids are forgotten, so stale results cannot replace the new translation. Per-paragraph generations cancel superseded language checks, and stale entries still in the batch debounce queue are dropped before sending, so only the new text is requested. Session end disconnects the change observer before removing inserted nodes.
- Other hover translation behaviour is unchanged: a non-unit paragraph on X can still be translated on demand, but changes outside X units are not re-translated.

### Page regions

- On sites outside the built-in list and on X runs in fallback (see Site content), page translation skips page-level headers, footers, navigation, and sidebars by default. Regions are recognised only by semantic HTML or ARIA roles, never by class names, ids, or content-scoring heuristics:

  | Setting | Region selector |
  |---|---|
  | `header` | `header, [role="banner"]` |
  | `footer` | `footer, [role="contentinfo"]` |
  | `navigation` | `nav, [role="navigation"]` |
  | `sidebar` | `aside, [role="complementary"]` |

- A region is page-level only when it has no ancestor matching `main, [role="main"], article`. An article's own header, an in-content table of contents, and a note box inside content are translated as before. A paragraph is skipped if its self-or-ancestor chain contains any disabled page-level region. For nested regions every enclosing switch must be on: enabling Navigation alone does not include a menu inside a page-level header.
- The options page offers four switches in the "Page regions" card: Header, Footer, Navigation, and Sidebar, all off by default. Each change saves immediately to `translateRegions` and survives reopening the options page and browser restarts.
- The skip applies to the page toggle, an `always` site rule, and content added later. Each page run snapshots `translateRegions` once at its start; skipped paragraphs are never registered with the viewport observer. A setting change neither sends newly enabled regions nor removes translations already shown: it applies from the next page translation (after restoring and toggling again, or on a new page load).
- An outer paragraph's own text leaves out skipped non-block region descendants, just as it leaves out excluded content. Regions on block tags are separate paragraphs and are skipped themselves. The paragraph tag list (see Paragraphs) is independent of these region switches; `article` remains a content landmark.
- Hover translation ignores page regions and all four switches. Hover-translated paragraphs inside skipped regions stay translated when the page is toggled, and restore removes them as usual.

### Target-language skip

- Before a paragraph is sent, its language is detected with `chrome.i18n.detectLanguage` (top language). The user never picks a source language.
- A paragraph is skipped when detection is reliable and the detected language matches the target language. When detection is unreliable or fails, the paragraph is translated.
- Matching compares primary language subtags (`en-US` matches `en`), except Chinese, which compares by script:
  - target `zh-TW` matches `zh-TW` and `zh-Hant`;
  - target `zh-CN` matches `zh`, `zh-CN`, and `zh-Hans`.
- So Simplified Chinese (`zh`, `zh-CN`, `zh-Hans`) is translated when the target is `zh-TW`, and Traditional Chinese (`zh-TW`, `zh-Hant`) is translated when the target is `zh-CN`.

### Insertion and restore

- On every site and every translation path (toggle, `always`, content added later, hover, and Retry), a translation returned unchanged inserts nothing. Every link or emoji marker (`<aN>`, `</aN>`, `<eN/>`) is removed from both the returned text and the sent source before they are trimmed and every whitespace run (including line breaks) is collapsed to one space before comparing exactly, so line-break differences alone still count as unchanged. Case and punctuation count as differences and are still shown. An unchanged result cancels the pending timer, removes any spinner and inline error, and does not mark the paragraph translated, so its original stays visible in translation-only mode. It counts as handled and is not sent again by the page run, viewport, or hover until restore, except changed X unit text (post text or article blocks). The Translation service still caches the returned text unchanged; cached results follow the same rule.
- Except for segmented posts, each translation that differs is appended as the paragraph's last child, after any nested paragraph elements: a `span` with `display: block` and the attribute `data-bilingual-web-translation`, so it renders as one block after the whole original text and stays valid inside `li`, `td`, and headings. Text runs are inserted with DOM APIs only, never `innerHTML`; the injected stylesheet sets `white-space: pre-line !important` so returned line breaks and blank lines display in place without interleaving lines or inserting `<br>` elements.
- A segmented X post shows one extension-owned copy inside the post, with each original segment followed by its own translation. Its text can be selected. The copy is inserted before trailing excluded controls such as Show more, or at the end if there are none. A post attribute and CSS hide its original child elements except the copy and excluded children, so Show more remains usable. X's own nodes are not moved or edited. The copy appears when any segment shows a differing translation, spinner, or inline error. When the last such result or indicator is cleared, the copy and attribute are removed; the post returns to its original display and its segments still count as handled. Restore also removes the copy and attribute.
- An intact `<aN>…</aN>` becomes a link at the reply's position with the original's `href`, `target`, `rel`, and `class` copied when present, plus its computed color set as an inline color with `!important` priority so host-page link rules cannot override it. Ordinary labels use the translated inner text. Verbatim labels use deep clones of the original child nodes, including hidden URL display spans, with all `id` attributes removed. Paragraphs sent with no items insert replies as plain text without marker parsing.
- An intact, known, unused `<eN/>` becomes a shallow copy of the original emoji image without its `id`, preserving its `src`, `alt`, and other attributes at the reply's position, including inside ordinary translated links. Other images are not copied. Repeated, unknown, or malformed emoji markers are dropped.
- Imperfect replies still insert a translation without retry or error. Known intact markers are restored once in reply order. Unknown, unpaired, or malformed markers lose their syntax and leave their inner text as plain text (or nothing); an unclosed opening marker leaves plain text through the end of the reply, and a truncated marker token loses only its syntax, never the words following it. Repeated ordinary-link markers keep their inner text as plain text. Repeated verbatim-link markers drop their inner content; a garbled pair with matching opening and closing ids also drops its inner content when the same verbatim item has an intact marker elsewhere. If a repeat has no closing marker or mismatched ids, only occurrences of that verbatim item's exact label are removed from its text run; other text stays plain, so a different ordinary link's text is never discarded. These rules apply even when the garbled copy precedes the intact marker, so the item is not shown twice. Other HTML-looking model text stays literal text, never markup.
- Every translated link keeps its original link's computed color on every translation path and in both display modes, without copying other style properties. The first live paragraph snapshot captures the color (at registration for page translation, or the first request for hover and changed X units); later snapshots and Retry reuse it rather than reading detached clones. Empty colors set nothing. This is a snapshot: hover translation may capture the original's `:hover` color, `getComputedStyle` does not expose `:visited` colors, and the copy's inline color overrides its own visited styling. A later page theme change does not refresh the captured color until restore and a new translation.
- After building a translation, each safe verbatim link not restored from an intact marker is recovered in original item order. Its first exact unmarked, normalised original label in a text node outside any restored link becomes the link in place; if no exact occurrence exists, a space and the link are appended at the end. Only exact text matches: `arewearmyet.com` does not match the original label `https://arewearmyet.com`, whose hidden scheme span is part of its text. Earlier items claim earlier text. Recovered links copy the same `href`, `target`, `rel`, `class`, computed color as an inline color with `!important` priority, and id-stripped original children as intact links; each item is restored at most once. Ordinary translated-text links and emoji whose markers are lost are not recovered or appended.
- A link is copied only if its resolved URL protocol is `http:`, `https:`, or `mailto:`. Unsafe destinations such as `javascript:` do not receive an anchor wrapper; their content is built as for safe links, preserving emoji and id-stripped verbatim children (including hidden spans).
- Every translation path (toggle, `always`, content added later, hover, Retry, and X re-translation after changed unit text) preserves links and emoji through the same insertion path. Each session snapshots the inline items associated with its sent source; registration also snapshots items while waiting for the viewport. Replies and Retry use those snapshots even if host elements mutate meanwhile, and X text changes collect fresh items with the new marked text.
- In bilingual mode the extension never edits the original paragraph's text nodes. Paragraph ids and per-paragraph state live in memory (`Map`/`WeakMap`), never in the DOM. The only marks on host elements are the display attributes described in Display modes, including `data-bilingual-web-original-scope` on inline ancestors of nested paragraph boundaries. Restore removes those attributes and the `data-bilingual-web-original` text wrappers.
- Restore removes every inserted element (translations, inline errors, pending spinners, and segmented X post copies, including re-translations), wrapper, and extension attribute, and the injected stylesheet, leaving the page's `body.innerHTML` and the root element's attributes byte-for-byte as they were before translating, in either display mode. Host changes such as changed X unit text (post text or article blocks) are preserved; the session change observer is disconnected before cleanup and late re-translation results insert nothing.
- The floating button lives outside `<body>` and is untouched by restore; it changes no root attributes.
- A translation that arrives after restore is dropped.
- A failed batch shows, in place of each of its paragraphs' translations, an inline error (see Errors). Restore removes the errors too.
- The page `<head>`, including the title, is never translated.

### Errors

- The Translation service rejects a failed batch with a typed failure, and the type (plus the status for `http`) travels with the reply from the background to the content script. A reply that is missing or unrecognised, or an error that is not a typed failure, counts as `network`.
- [YouTube bilingual subtitles](#youtube-bilingual-subtitles) use the same messages below but a shared player status and failed-cue Retry rather than inline paragraph errors.
- Each paragraph of the failed batch gets an inline error in place of its translation, as the last child of the paragraph or of the segment group inside an X post copy: a `span` with `display: block` and the attribute `data-bilingual-web-error`, holding the message and a "Retry" button. Like translations, error elements are never collected as paragraphs and their text is never sent.
- An error for a translation run that was already restored is dropped. A failed batch writes nothing to the cache.
- A paragraph missing from an otherwise successful reply shows a `badResponse` error.

| Type | Cause | Message |
|---|---|---|
| `invalidKey` | HTTP 401 or 403, or no key set when the service is called | "Invalid OpenRouter API key." |
| `insufficientCredits` | HTTP 402 | "OpenRouter credits exhausted." |
| `rateLimited` | HTTP 429 | "Rate limited by OpenRouter." |
| `http` | any other non-2xx status | "OpenRouter error (HTTP <status>)." |
| `network` | `fetch` rejects, or the request is still pending after 60 s (aborted) | "Network error." |
| `badResponse` | malformed output: no message content, a body that is not JSON, not a JSON array of strings of the right length, or a paragraph missing from a successful reply | "Unexpected response from the model." |

#### Retry

- For webpage translation, pressing Retry re-sends only that paragraph, or only the failed segment for an error inside a segmented X post copy. It goes through the same batcher as viewport-gated paragraphs, so paragraphs retried within the 100 ms debounce share one request. Paragraphs that already succeeded are never re-sent, except changed X unit text (post text or article blocks).
- On Retry the error stays and its button is disabled, so a second press sends nothing. If the retried paragraph still has no result after 300 ms from hand-off to the batcher, the pending spinner replaces the error.
- On success the spinner, or the error if no spinner showed yet, is replaced by the translation unless it is returned unchanged; an unchanged result removes the spinner or error without inserting anything and keeps the original visible. On failure it is replaced by a fresh error with the new failure's message and a working Retry. A result before 300 ms clears or replaces the error directly without a spinner.
- Retry belongs to the current translation run: a retry that answers after restore inserts nothing.
- The click is handled by the extension alone: it does not propagate to host page listeners, and a Retry inside a host link does not navigate.

### Display modes

- The popup offers a display mode control (Bilingual / Translation only) while a key is set. The choice is saved as `displayMode` and is the default for the next page.
- **Bilingual:** each translated paragraph shows its original followed by its translation. Under `p`, `div`, `blockquote`, `figcaption`, `details`, `figure`, `section`, and `article`, the translation starts one blank line below the original (`margin-top: 1lh !important`, one line height of the translation's font). Translations under `li`, `td`, `th`, `dt`, `dd`, `h1`–`h6`, `summary`, `ul`, `ol`, `dl`, `table`, and `caption` keep their tight spacing. Spinners and inline errors keep their existing spacing. A segmented X post uses the same blank-line gap before each translation and one blank line between consecutive segment groups.
- **Translation-only:** translations have no added blank-line gap. Each paragraph whose translation is shown hides only its own original text and inline content; the paragraph itself and its appended translation stay visible. A nested element on the fixed paragraph list and everything inside it are never hidden by the enclosing paragraph, even if the nested element has no translation of its own. Inline ancestors of a nested listed element stay visible too, but their original text and other inline content are hidden. Inside X units, nested wrappers are original inline content and are hidden with the whole post text or article block. Translated article titles and body blocks hide their whole original; article image and video sections and the cover image remain visible because they are separate, untranslated content. Excluded content such as inline code and X's Show more control stays visible, as do translations, errors, and spinners. Other inline elements, images included, are hidden with the original text. A paragraph still waiting for its translation, skipped as already in the target language, returned unchanged, or showing an inline error keeps its original visible, so no text disappears without a replacement.
- In a segmented X post, the original post elements stay hidden in both modes. Translation-only shows the translation, spinner, or error for each segment with one blank line between groups; a segment with none of these shows its original instead. Mode switches do not move or wrap the post's original nodes.
- Translation links and emoji images remain visible in translation-only mode while their originals are hidden; links stay clickable through ordinary navigation without forwarding clicks to the original. They live inside the translation span, are excluded from collection, and are removed together with it on restore.
- Rendering: while the page is translated, or holds hover translations, the document root carries `data-bilingual-web-mode` with the current mode and the page has one injected `<style data-bilingual-web-stylesheet>` scoped to extension-owned selectors. Outside segmented post copies, a translated paragraph carries `data-bilingual-web-translated`; a translated X unit (post text, article title, or body block) also carries `data-bilingual-web-unit`, removed when unmarked or restored. In translation-only mode, `data-bilingual-web-original-scope` marks the inline ancestors of nested listed elements so the stylesheet keeps those ancestors visible and hides their own original children. Bare original text in a translated paragraph or a marked inline ancestor is wrapped in `<span data-bilingual-web-original>` so it can be hidden by CSS. When nested listed elements are added or removed, these inline paths update without re-requesting the surrounding paragraph's translation. Switching back to bilingual or restoring removes the scope marks and moves each original text node back in place of its wrapper.
- The content script watches settings: a mode change applies to the translated page, and to hover translations on a page that shows the original, at once, with no new request. Paragraphs translated later follow the current mode. While the page shows the original with no hover translations, a mode change is only saved.
- The extension's own wrappers and attribute changes are never collected as new paragraphs.
- Restore brings the originals back in either mode (see Insertion and restore).

### Translation styles

- The popup offers a translation style control (None / Grey text / Dashed underline) while a key is set. The choice is saved as `translationStyle` and is the default for the next page.
- **None:** translations look like normal page text; no visual change beyond their own line and the bilingual blank line for body paragraphs (see Display modes).
- **Grey text:** non-link translation text uses a mid-grey colour (`#808080`); translated links keep the original link's captured computed color, not grey.
- **Dashed underline:** translations get a dashed underline (`text-decoration: underline dashed`), links included, without changing colour; translated links keep the original link's captured computed color. Neither style changes spinners or errors.
- Rendering: while the page is translated, or holds hover translations, the document root carries `data-bilingual-web-translation-style` with the current style, and the injected stylesheet styles `[data-bilingual-web-translation]` by it. Styles apply in both display modes, including to each segment translation in a segmented X post.
- A style change applies to the translated page, and to hover translations, at once, with no new request; while the page shows the original with no hover translations it is only saved. Restore removes the attribute and stylesheet with everything else.

### Hover translation

- With `hoverEnabled` on, holding the `hoverModifier` key (Shift by default) while the pointer is over a paragraph translates only that paragraph. It fires on `keydown` of the modifier with the pointer over the paragraph, and on `mousemove` with the modifier held.
- The options page holds the hover controls: a "Hover translation" on/off switch (`hoverEnabled`, on by default) and a "Hover modifier key" choice of Shift, Alt, or Ctrl (`hoverModifier`, Shift by default). Each change is saved at once.
- A modifier pressed while focus is in an editable field (`input`, `textarea`, `select`, `[contenteditable]`) is typing and triggers nothing. The paragraph under the pointer is forgotten when the pointer leaves the page or the page scrolls, until the pointer moves again.
- Only the modifier currently in settings counts; the content script follows settings changes live, so switching to Alt makes Shift stop and Alt start, and turning hover off stops it, without reloading the page.
- On X, a pointer inside post text, an article read-view title, or an eligible article body block targets that enclosing unit, including over a mention, link, or nested body block. Hovering the title translates only the title; hovering a body block translates only that block. Elsewhere, including outside X units, hover targets the nearest ancestor (or the hovered element itself) on the fixed tag list in Paragraphs, including structural containers such as `summary`. The same own-text and exclusion rules apply, but page regions are ignored. Over excluded content (for example inline `code`, an `input`, or `.notranslate`) or over the extension's own translations, errors, spinners, or floating button, nothing is sent.
- Hover follows the same root rule as page translation: `translate="no"` on `<html>` or `<body>` does not block hover, but `.notranslate` on either element does. `translate="no"` on other elements still excludes their content from hover.
- On X hosts, hovering a button inside new post text, the old "Show more" control, or their descendants sends nothing; hovering post text omits the control text.
- Hovering a multi-paragraph X post uses the same segmented path as page translation. The extension-owned copy and its descendants do not trigger hover. A hover paragraph takes the same path as page translation: key gate (no key, nothing is sent), target-language skip, the 100 ms batcher, the cache, rendering in the current display mode and style, and inline errors with Retry.
- A paragraph is sent at most once, except changed X unit text (post text or article blocks): hovering a paragraph already translated, returned unchanged, pending, or showing an error (by hover or by the page toggle) sends nothing. On X hosts, a change to handled X unit text (post text or article blocks) automatically re-translates it even while the page state is original. Use Retry on an error.
- Hover translations do not change the page state: the page still counts as showing the original, so the popup reads "Translate page". Toggling then translates the rest of the eligible page content, following the built-in site-content rule (see Site content) or, on unlisted sites and X runs in fallback, skipping disabled page-level regions; it keeps hover translations and never re-sends a paragraph already handled by hover, including one returned unchanged, except changed X unit text (post text or article blocks).
- Restore removes every inserted translation, error, and spinner, hover ones included, with the display attributes and stylesheet, so the page is byte-for-byte as before (see Insertion and restore). A hover result that arrives after restore inserts nothing. With no API key, a toggle on a page holding hover translations removes them, since nothing can be sent to translate the rest.

### Site rules

- These rules govern webpage translation, hover and the floating button. [YouTube bilingual subtitles](#youtube-bilingual-subtitles) are independent: even under `never`, the player button still appears and can translate on click with a key.

- A site rule is keyed by the page's `location.hostname` (for example `news.example.com`), so the same site rule applies to every page on that hostname. A hostname with no entry in `siteRules` follows the default behaviour unless a tab mark resumes translation. Rules live in `chrome.storage.local` with the other settings, so they survive browser restarts.
- The content script reads the rule for its hostname once, when it starts on a page:
  - `always`: the page enters the translated state automatically, exactly as if the toggle had been pressed, subject to the same key gate: with no key, nothing is sent and the page stays original.
  - `never`: the page does not resume from a tab mark. The toggle (keyboard command and popup button) does nothing, leaves the page original, and sends no request; hover translation sends nothing either, and no floating button is shown.
- The rule read at load governs the page for its lifetime. A rule changed later takes effect from the next page load; the open page keeps its current state and behaviour.
- The content script reports its hostname and the rule in effect (`default`, `always`, or `never`) together with its state, for the popup. It answers only after reading the rule and starting any automatic translation. If the settings cannot be read, the page follows the default rule.
- Popup control (shown only while a key is set and the active tab's content script answers): "This site:" followed by the hostname the content script reports (the extension has no `tabs` permission), and a choice of "Default", "Always translate", or "Never translate". It shows the saved rule for that hostname. Choosing "Always translate" or "Never translate" saves that rule under the hostname in `siteRules`; choosing "Default" removes the hostname's entry. Rules for other hostnames are kept. When injection is rejected or no valid content-script status is returned after the one injection and retry in Toggle, the control is not shown.
- When the rule in effect for the open page (as its content script reports it) is `never`, the popup's translate button is disabled and the popup shows "Translation is off for this site." The disabled state follows the open page's rule, not a rule just changed in the popup, matching the next-page-load rule above.

### Prompt

- Page mode uses a fixed system prompt. It names the target language (name and code, for example "German (de)") and tells the model to detect each paragraph's source language itself; the user never picks a source language.
- When the target is `zh-TW`, it asks for Traditional Chinese in Taiwan usage: Taiwan vocabulary and Taiwan punctuation.
- It asks the model to keep each paragraph's line breaks (`\n`) and blank lines in the same places. A different returned line count is accepted as returned, with no retry or error; only the reply's paragraph count and format are validated.
- It explains `<aN>…</aN>` link markers and `<eN/>` emoji markers: keep every marker exactly once, put link markers around their translated words and emoji markers at the matching place, and leave @mention, #hashtag, $cashtag, and URL link text unchanged.
- It includes the page title as context only.
- The paragraphs go in as a numbered JSON array of `{"n": number, "text": string}`. The model must reply with a JSON array of strings of the same length, in order; a reply wrapped in a Markdown code fence is accepted. Any other reply fails that batch.
- Requests go to `https://openrouter.ai/api/v1/chat/completions` with the saved key and model.

## UI text

All extension UI text is English and lives in `utils/messages.ts`, including the extension name and description in the manifest, page titles, [YouTube player labels and notices](#youtube-bilingual-subtitles), [failure messages](#errors) and "Retry".
