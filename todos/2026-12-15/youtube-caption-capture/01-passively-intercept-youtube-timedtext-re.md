Status: in_progress
# 01: Passively intercept YouTube timedtext responses in MAIN world

**What to build:** A `MAIN`-world `document_start` content script on `https://www.youtube.com/*` (top frame only) that passively observes the YouTube player's own `/api/timedtext` (`json3`) responses across both `fetch` and `XMLHttpRequest`, buffering the latest valid English caption payload in memory for the active watch `videoId` without modifying the player's responses, issuing standalone caption fetches, sending translation requests, or adding any new Chrome permissions.

**Source:** `specs/2026-12-15/youtube-caption-capture.md` (`https://github.com/techeternalriverco/bilingual-web/issues/4`)

**Covers:** #1

**Blocked by:** None (can start immediately)

- [x] Registers a `MAIN`-world content script in the extension manifest matching `https://www.youtube.com/*` at `document_start` in the top frame only (`world: 'MAIN'`), adding zero new install-time `permissions` or `host_permissions`.
- [x] Passively intercepts `/api/timedtext` responses from both `fetch` (cloning responses so the caller's body consumption is undisturbed) and `XMLHttpRequest` (without interfering with the caller's handlers) on top-frame `www.youtube.com` watch pages with an active `videoId`.
- [x] Buffers only HTTP 2xx responses carrying a non-empty, parseable `json3` payload (JSON object with an `events` array) whose request URL targets `/api/timedtext`, has an English source `lang` (`en` or `en-*`, case-insensitive) with no `tlang` translation override, and matches the current active watch `videoId`.
- [x] Classifies intercepted payloads as `kind: 'asr'` when the request URL has `kind=asr` (case-insensitive) and `kind: 'manual'` otherwise, keying buffered entries in memory by `(videoId, kind, languageCode)` (case-insensitive on language code) so an ASR payload or lower-priority English variant never overwrites a different English track for the same video.
- [x] Ignores empty bodies (such as `pot`-rejected HTTP 200 responses), malformed JSON, non-English tracks, auto-translated `tlang` payloads, mismatched `videoId` responses, and non-watch pages including YouTube Shorts (`/shorts/*`).
- [x] Issues zero standalone caption `fetch` requests and zero translation requests, and reads or writes no extension storage.
- [x] Automated tests verify passive `fetch` and `XMLHttpRequest` interception, untouched caller responses, `(videoId, kind, languageCode)` buffering, rejection of empty/malformed/non-English/`tlang`/mismatched-video/Shorts payloads, and zero translation requests.

**Validation:** Run `pnpm test <new MAIN-world interceptor test file>` to verify passive interception and buffering behavior, `pnpm compile` to verify TypeScript types, and `pnpm lint` to verify Biome formatting and lint rules.

**Results:** `pnpm test utils/youtube-capture.test.ts` passed (3 tests); `pnpm compile` and `pnpm lint` passed.
