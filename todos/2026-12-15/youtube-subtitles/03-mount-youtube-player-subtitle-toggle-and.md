Status: in_progress
# 03: Mount YouTube player subtitle toggle and watch-page lifecycle

**What to build:** A plain-TypeScript bilingual subtitles toggle button in `.ytp-right-controls` next to YouTube's native CC button on top-frame `https://www.youtube.com/watch?v=<videoId>` pages—wired end-to-end with the shared caption bridge, lookahead scheduler, and Shadow DOM overlay—with English labels/tooltips defined in `utils/messages.ts`, default OFF state, explicit `siteRules` carve-out, API key gate opening the options page without sending requests, live settings updates through the background page-settings channel, and full reset/cleanup on same-tab SPA navigation or content script invalidation.

**Source:** `specs/2026-12-15/youtube-subtitles.md` (`https://github.com/techeternalriverco/bilingual-web/issues/6`)

**Covers:** `#1, #2, #3`

**Blocked by:** 01, 02

- [x] On top-frame `https://www.youtube.com/watch?v=<videoId>` pages, mounts at most one plain-TypeScript `<button type="button">` inside `.ytp-right-controls` adjacent to `.ytp-subtitles-button` when present (observing asynchronous player rendering, removing stale duplicate buttons, and removing the button when leaving `/watch` or on invalidation), with click propagation stopped.
- [x] Defines all new English UI strings in `utils/messages.ts` (`aria-label`: `"Bilingual subtitles"`, OFF/initial-fallback `title`: `"Turn on bilingual subtitles"`, ON `title`: `"Turn off bilingual subtitles"`) and uses existing `messages.noApiKeyPrompt` (`"Set your OpenRouter API key to start translating."`) as `title` when `hasApiKey` is `false`, updating live as settings or toggle state change.
- [x] Starts OFF (`aria-pressed="false"`) even when `siteRules['www.youtube.com'] === 'always'` or a tab translation mark is active, and toggles ON/OFF only on manual click; remains shown and translates when clicked even when `siteRules['www.youtube.com'] === 'never'` or `floatingButtonEnabled === false`, while webpage translation, hover translation, and the floating button continue following `siteRules` unchanged.
- [x] Enforces the API key gate: when `hasApiKey` is `false`, clicking opens the options page via the background `openOptionsPage` channel and sends zero translation or caption requests while staying OFF; if settings fail to load, stays OFF without sending requests; if `hasApiKey` becomes `false` live while ON, turns OFF immediately with full cleanup.
- [x] Shares the single top-frame caption bridge lifecycle without duplicate responders or disconnect hooks; when toggled ON with `hasApiKey === true`, requests English captions, connects the lookahead scheduler and Shadow DOM overlay, reverts cleanly to OFF (restoring native CC) if captions are unavailable or empty, and discards late caption replies if toggled OFF, navigated, or invalidated while pending.
- [x] Applies live settings pushes from the background page-settings channel (`targetLanguage` / `model` re-translate via scheduler reset, `displayMode` updates overlay immediately) without ever importing extension storage or `apiKey` into the content script.
- [x] Switching to a different video in the same tab (SPA navigation / `videoId` change, `yt-navigate-finish`, History API, or back/forward navigation) or content script invalidation (`ctx.signal` abort) resets bilingual subtitles to OFF, stops in-flight scheduling, discards late replies, removes the overlay (and button on invalidation or leaving `/watch`), detaches all listeners/observers, and restores native `.ytp-caption-window-container` visibility.

**Validation results:** `pnpm test utils/youtube-subtitles.test.ts utils/content.test.ts utils/content-imports.test.ts utils/youtube-capture.test.ts` passed (75 tests). `pnpm compile` and `pnpm lint` passed.

**Validation:**
- `pnpm test <youtube subtitles integration test file> utils/content.test.ts utils/content-imports.test.ts` — verifies button mounting/placement/deduplication, `utils/messages.ts` labels and tooltips, default OFF and manual toggle ON/OFF, `siteRules['www.youtube.com'] === 'never'` carve-out, API key gate opening options page without translation requests, live settings changes, caption unavailable/race handling, SPA navigation reset, content script invalidation cleanup, and content-script storage boundary compliance.
- `pnpm compile` — verifies TypeScript types check cleanly.
- `pnpm lint` — verifies Biome formatting and linting pass with no disallowed comments.
