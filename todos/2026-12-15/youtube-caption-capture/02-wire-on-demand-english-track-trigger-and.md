Status: in_progress
# 02: Wire on-demand English track trigger and bridge

**What to build:** A namespaced, same-window, same-origin `window.postMessage` bridge (`source: 'bilingual-web-youtube-captions'`) and content-script capture controller on top-frame `www.youtube.com` pages that inspects available caption tracks on the active YouTube player, selects English with strict manual-first priority, delivers parsed timestamped cues from buffered or player-triggered `json3` payloads, and exposes `requestEnglishCaptions` and non-mutating `getCaptionState` inspection.

**Source:** `specs/2026-12-15/youtube-caption-capture.md` (`https://github.com/techeternalriverco/bilingual-web/issues/4`)

**Covers:** #2

**Blocked by:** 01

- [x] Connects the `MAIN`-world interceptor and the isolated-world content script on top-frame `www.youtube.com` pages over `window.postMessage` validating `event.source === window`, `event.origin === window.location.origin`, and channel `source: 'bilingual-web-youtube-captions'`, including reading captions already buffered between `document_start` and `document_idle`.
- [x] Handles page-to-content-script request envelopes `{ source: 'bilingual-web-youtube-captions', kind: 'request', requestId, action }` for `requestEnglishCaptions` and `getCaptionState` and replies with matching `{ source: 'bilingual-web-youtube-captions', kind: 'response', requestId, action, result }`, plus exposes a programmatic capture controller inside the content script for downstream features.
- [x] `getCaptionState` returns `{ videoId, hasBufferedPayload, track, cues }` without mutating capture state or triggering player track loads.
- [x] On `requestEnglishCaptions`, returns `{ status: 'unavailable', videoId: null, reason: 'unsupported-page' }` on top-frame non-watch `www.youtube.com` pages (including `/shorts/*`) or if the programmatic controller is called on an unsupported page or subframe, and leaves embedded YouTube iframes on third-party sites untouched (no subframe responder).
- [x] On supported watch pages, inspects available caption tracks from the active YouTube player in the `MAIN` world using the parser Spec's strict English track selection (`manual` first, `asr` second, exact `en` preferred over `en-*`): returns `{ status: 'unavailable', videoId, reason: 'player-unavailable' }` when the bridge or player is unavailable, and `{ status: 'unavailable', videoId, reason: 'no-english-track' }` when no English source track exists.
- [x] Reuses a matching buffered `json3` payload for `(videoId, kind, languageCode)` (case-insensitive) immediately when available; otherwise drives the active YouTube player's own caption API to load the selected track without issuing standalone caption `fetch` requests, waits within a bounded timeout for the matching intercepted payload, parses it with the parser Spec's manual/ASR parser, and returns `{ status: 'ready', videoId, track: { languageCode, kind }, cues }` (or `{ status: 'unavailable', videoId, reason: 'timeout' | 'aborted' | 'player-unavailable' }`).
- [x] Preserves the content-script storage boundary (no runtime imports of extension storage) and sends zero translation requests.
- [x] Automated tests verify `requestEnglishCaptions` and `getCaptionState` across buffered-before-`document_idle`, manual-over-ASR selection, exact-`en`-over-regional mismatch avoidance, ASR-only fallback, non-English-only (`no-english-track`), player-triggered fetch without standalone `fetch`, timeout, player-unavailable, and Shorts/unsupported-page flows.

**Validation:** Run `pnpm test <bridge and capture test files> utils/content-imports.test.ts` to verify the on-demand trigger, bridge, and content-script storage boundary, `pnpm compile` to verify TypeScript types, and `pnpm lint` to verify Biome formatting and lint rules.

**Results:** `pnpm test utils/youtube-capture.test.ts utils/content-imports.test.ts` passed (17 tests); `pnpm compile` and `pnpm lint` passed.
