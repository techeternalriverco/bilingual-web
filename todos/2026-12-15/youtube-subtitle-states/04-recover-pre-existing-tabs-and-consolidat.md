Status: in_progress
# 04: Recover pre-existing tabs and consolidate behavior docs

**What to build:** When the user clicks the bilingual subtitle button on a pre-existing open YouTube watch tab where the `MAIN`-world caption bridge is absent, request one on-demand `MAIN`-world bridge injection (`content-scripts/youtube.js`, `world: 'MAIN'`, `target: { tabId, documentIds: [sender.documentId] }`) through the background service worker (validating active top-frame `https://www.youtube.com` sender and deduplicating per document with no new manifest permissions) and retry caption capture once; fall back cleanly without unhandled errors to `messages.subtitleReloadTab` if injection fails or caption capture still cannot recover. Consolidate and verify `docs/behavior.md` so all YouTube bilingual subtitle rules and English UI strings match the implementation.

**Source:** `specs/2026-12-15/youtube-subtitle-states.md`

**Covers:** #6, #7

**Blocked by:** 02, 03

- [x] When clicking the player button and no `MAIN`-world bridge confirms the caption inspection before timeout, the content script requests dynamic `MAIN`-world injection of `content-scripts/youtube.js` (`world: 'MAIN'`, `target: { tabId, documentIds: [sender.documentId] }`) from the background service worker and, on success while the click session is still current, retries `requestEnglishCaptions()` once; a successful retry proceeds into normal bilingual subtitle playback, `no-english-track`/empty cues shows `messages.subtitleNoEnglishCaptions`, `player-unavailable`/`timeout` shows `messages.subtitleReloadTab`, and `aborted`/`unsupported-page` reverts silently to OFF.
- [x] The background injection handler accepts only active top-frame senders (`sender.tab?.id !== undefined`, `sender.frameId === 0`, non-empty `sender.documentId`, active `documentLifecycle` when present) whose URL origin is `https://www.youtube.com`, deduplicates concurrent bridge injections per document, returns a boolean success result without unhandled rejections, and keeps manifest permissions (`storage`, `scripting`, `activeTab`), host permissions (`https://openrouter.ai/*`), and `content_scripts` unchanged.
- [x] If dynamic injection fails or is rejected (or the extension context is invalidated), no unhandled error is thrown, the button reverts to OFF, native `.ytp-caption-window-container` stays unhidden, zero OpenRouter requests are sent, and `messages.subtitleReloadTab` is displayed.
- [x] If an already-live `MAIN`-world bridge confirms inspection and returns `player-unavailable` or `timeout`, no duplicate `MAIN`-world bridge injection is attempted; the button reverts to OFF, native CC stays unhidden, zero OpenRouter requests are sent, and `messages.subtitleReloadTab` is displayed; direct programmatic `getCaptionState` / `requestEnglishCaptions` contracts remain unchanged.
- [x] `docs/behavior.md` (`Extension surfaces`, `YouTube bilingual subtitles`, and cross-references to `Errors` and `UI text`) accurately consolidates all YouTube bilingual subtitle rules and exact English UI strings from `utils/messages.ts` with no contradictions.

**Validation:** `pnpm test utils/youtube-subtitles.test.ts utils/youtube-capture.test.ts utils/messaging.test.ts utils/background.test.ts` (verifies missing-bridge detection, background top-frame YouTube origin and document ID validation and per-document deduplication, dynamic injection recovery and reload-prompt fallback without unhandled errors, live-bridge no-duplicate-injection guard, and unchanged programmatic capture contracts); `pnpm compile` and `pnpm lint` (verifies TypeScript compilation, formatting, and lint rules).

**Validation results:** All 141 targeted tests passed. `pnpm compile` and `pnpm lint` passed.
