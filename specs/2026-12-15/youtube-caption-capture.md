Status: ready_for_planning
# YouTube caption capture

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/4`

Depends on:
- `specs/2026-12-15/youtube-caption-parser.md`: English caption track priority selection and manual/ASR `json3` caption parsing into normalized timestamped cues

## Problem Statement

YouTube enforces Proof of Origin Token (`pot`) checks on `/api/timedtext`, so standalone extension `fetch` requests against caption track URLs frequently return HTTP 200 with empty bodies. Without passive capture of the YouTube player's own authenticated caption responses, an on-demand English track trigger, and strict state resets on SPA navigation and extension invalidation, downstream subtitle translation cannot reliably obtain English captions for the active video without leaking stale cues across videos or leaving orphaned hooks behind.

## Solution

Passively intercept the YouTube player's own `/api/timedtext` (`json3`) responses from a `MAIN`-world content script at `document_start` on `https://www.youtube.com/*` without adding any new Chrome permissions or sending any translation requests. Buffer the latest English caption payload in memory for the active watch video, expose a page-to-content-script on-demand trigger that inspects the active player's tracks using strict English selection priority and parses captured cues via the caption parser, reset buffered and active capture state immediately on YouTube SPA navigation, clean up listeners and state completely on content-script invalidation, and document all new rules in `docs/behavior.md`.

## User Stories

1. As a Chrome user on `www.youtube.com`, I want the extension to passively intercept the YouTube player's own `/api/timedtext` (`json3`) English responses from the `MAIN` world at `document_start` and buffer the latest payload in memory for the current `videoId` without adding new Chrome permissions or sending translation requests, so that authenticated captions are captured reliably with no extra install warnings or network cost.
2. As a reader or downstream YouTube subtitle feature, I want an on-demand page-to-content-script trigger that inspects available caption tracks on the active YouTube player, selects manual English first or auto-generated English second, delivers parsed timestamped English cues, or explicitly reports when no English caption track is available, so that English captions can be obtained reliably on demand.
3. As a reader navigating between videos on YouTube's SPA, I want buffered caption payloads and active capture state cleared immediately whenever `yt-navigate-finish` fires or the active `videoId` changes, so that captions from a previous video are never leaked to a new video or a non-watch page.
4. As a user reloading or updating the extension, I want content-script invalidation to disconnect all caption capture listeners, cancel in-flight requests, and clear capture state with no residual side effects, so that the page stays clean and existing webpage translation continues working without regressions.
5. As a maintainer, I want `docs/behavior.md` to document YouTube English caption capture, track-selection priority, ASR merging, SPA reset, and invalidation cleanup rules, and the built manifest zip to preserve existing permissions, so that product rules and permission guarantees stay accurate and enforced.

## Implementation Decisions

- **Scope of pages and manifest permissions.**
  - The `MAIN`-world interception content script is declared in the extension manifest for `https://www.youtube.com/*` at `document_start` in the top frame only (`world: 'MAIN'`).
  - No new install-time permissions or host permissions are added: `manifest.json` keeps exactly `storage`, `scripting`, and `activeTab` in `permissions`, and `https://openrouter.ai/*` in `host_permissions`. Tighten `pnpm check:zip` so it enforces exact equality for `permissions` (rejecting any added permission, not just checking inclusion) alongside exact `host_permissions`.
  - Capture operates only on top-frame `www.youtube.com` watch pages with an active `videoId` (such as `/watch?v=<videoId>`). Embedded YouTube iframes on third-party sites are excluded because neither content script runs in subframes (no `postMessage` responder runs inside an embedded iframe). Top-frame non-watch `www.youtube.com` pages (including YouTube Shorts `/shorts/*` and pages without an active watch `videoId`) do not capture or buffer captions and respond to `requestEnglishCaptions` with `{ status: 'unavailable', videoId: null, reason: 'unsupported-page' }` (as does the programmatic capture controller if called on an unsupported page or subframe).
  - Capturing captions never sends any OpenRouter or background translation requests and never reads or writes extension storage, preserving the existing content-script storage boundary.
- **Passive `MAIN`-world interception and per-`videoId` memory buffer.**
  - At `document_start`, the `MAIN`-world script passively observes the YouTube player's own `/api/timedtext` responses (covering both `fetch` and `XMLHttpRequest`) without blocking, altering, or consuming the player's own response body.
  - Only HTTP 2xx responses containing a non-empty, parseable `json3` payload (valid JSON object with an `events` array) whose request URL targets `/api/timedtext`, carries an English source `lang` (`en` or `en-*`, case-insensitive) with no `tlang` translation override, and matches the current active watch `videoId` are buffered. Intercepted payloads are classified as `kind: 'asr'` when the request URL carries `kind=asr` (case-insensitive) and `kind: 'manual'` otherwise.
  - Empty bodies (such as `pot`-rejected HTTP 200 responses), non-English tracks, auto-translated tracks (`tlang`), malformed JSON, and responses whose `v` parameter does not match the current `videoId` are ignored and never buffered.
  - Buffered payloads live in memory only, scoped to the current `videoId` and keyed by `(videoId, kind, languageCode)` (case-insensitive on `lang` / `languageCode`) so an ASR payload or a different English variant never overwrites or satisfies a request for a higher-priority English track for that video.
  - The extension never issues standalone direct `fetch` requests against caption track `baseUrl` URLs; it relies exclusively on the player's own authenticated `/api/timedtext` responses.
- **Page-to-content-script bridge and on-demand English track trigger.**
  - The `MAIN`-world script and the isolated-world content script on `www.youtube.com` (top frame) communicate over a namespaced, same-window, same-origin `window.postMessage` channel (`event.source === window`, origin validated against `window.location.origin`, channel identifier `source: 'bilingual-web-youtube-captions'`).
  - Because the `MAIN`-world script starts at `document_start` and the isolated-world content script starts at `document_idle`, the bridge allows the content script to read captions already buffered before `document_idle` as well as newly intercepted payloads.
  - Exposes a documented page-to-content-script trigger on this channel as well as a programmatic capture controller inside the content script for downstream features:
    - Request envelope: `{ source: 'bilingual-web-youtube-captions', kind: 'request', requestId: string, action: 'requestEnglishCaptions' | 'getCaptionState' }`.
    - Response envelope: `{ source: 'bilingual-web-youtube-captions', kind: 'response', requestId: string, action: 'requestEnglishCaptions' | 'getCaptionState', result }`.
    - `getCaptionState` is non-mutating and returns `{ videoId: string | null, hasBufferedPayload: boolean, track: { languageCode: string, kind: 'manual' | 'asr' } | null, cues: Array<{ startMs: number, endMs: number, text: string }> }`, reflecting the active watch `videoId`, whether a raw English payload is currently buffered, and the latest parsed track and cues (all empty/null after reset or on unsupported pages).
  - On `requestEnglishCaptions`:
    1. If the current page is not a supported `www.youtube.com` watch page with an active `videoId`, respond immediately with `{ status: 'unavailable', videoId: null, reason: 'unsupported-page' }`.
    2. Inspect available caption tracks on the active YouTube player in the `MAIN` world (checking the active player's caption track list / player response) and select the English track using the priority rules from `specs/2026-12-15/youtube-caption-parser.md` (manual English first, ASR English second). If the `MAIN`-world bridge or YouTube player is not available, respond with `{ status: 'unavailable', videoId, reason: 'player-unavailable' }`.
    3. If no English caption track exists, respond explicitly with `{ status: 'unavailable', videoId, reason: 'no-english-track' }`.
    4. If a matching `json3` payload for the current `videoId`, selected track `kind` (`manual` or `asr`), and selected `languageCode` (case-insensitive) is already buffered, parse it immediately with the parser from `specs/2026-12-15/youtube-caption-parser.md` and return `{ status: 'ready', videoId, track: { languageCode, kind }, cues }`.
    5. Otherwise, ask the active YouTube player in the `MAIN` world to activate/select that English track via the player's caption controls/API so the player issues its own authenticated `/api/timedtext` request, wait within a bounded timeout for the matching intercepted `json3` payload for `(videoId, kind, languageCode)`, parse it, and return the `ready` result, or return `{ status: 'unavailable', videoId, reason }` where `reason` is `'timeout'` if no matching payload arrives in time, `'aborted'` if cancelled by SPA navigation or invalidation, or `'player-unavailable'` if the player cannot be driven.
- **YouTube SPA navigation reset.**
  - Listen for YouTube SPA navigation (`yt-navigate-finish`) and detect active `videoId` changes (including History API navigation, `popstate`, and navigation from a watch page to another watch page, home page, or `/shorts/*`).
  - Whenever navigation changes the active `videoId` (or leaves a watch page), immediately clear all buffered raw payloads in the `MAIN` world, clear parsed cues and active capture state in the content script, and abort/discard any in-flight capture requests or late `/api/timedtext` responses belonging to the previous `videoId` so stale captions never leak to the new video.
- **Extension invalidation and reload cleanup.**
  - On content-script invalidation (`ctx.signal` abort), the isolated-world content script disconnects all message and navigation listeners, cancels all pending capture waits and timers (settling pending requests as `unavailable` with reason `'aborted'`), clears all in-memory capture state, and unconditionally notifies the `MAIN`-world bridge to disconnect its listeners, clear its in-memory buffer, and deactivate/restore its passive `fetch` and `XMLHttpRequest` hooks so no residual listeners, timers, or side effects remain.
  - Because `MAIN`-world interception arms at `document_start`, a replacement isolated-world content script injected on demand into an already-open tab without reloading the page cleanly reports YouTube caption capture unavailable (`'player-unavailable'`) until the tab is reloaded, while existing webpage translation continues working normally.
  - Existing webpage translation behavior on YouTube and all other sites (toggle, hover, floating button, site rules, tab marks, invalidation cleanup) remains unchanged with zero regressions.
- **Product rules documentation (`docs/behavior.md`).**
  - Update `docs/behavior.md` to document:
    - Under Extension surfaces: the `MAIN`-world content script on `https://www.youtube.com/*` at `document_start` (top frame only, no new install-time permissions or host permissions), its invalidation cleanup, and the reload note that caption capture requires a page load after invalidation/on-demand re-injection.
    - A dedicated YouTube English caption capture section covering passive `/api/timedtext` (`json3`) interception, strict English track-selection priority (manual English > ASR English > unavailable), manual parsing and ASR sentence merging rules (including punctuation, speech pause, and length/duration bounds), the on-demand page-to-content-script trigger protocol (`requestEnglishCaptions` and `getCaptionState`), SPA navigation reset on `yt-navigate-finish` / `videoId` changes, excluded surfaces (Shorts, embedded iframes, non-English tracks), and invalidation cleanup.

## Testing Decisions

- Test external behaviour of the `MAIN`-world passive interceptor, the page-to-content-script bridge and on-demand trigger, SPA navigation resets, invalidation cleanup, and manifest verification:
  - Passive interception buffers valid English `json3` payloads for the active `videoId` without disturbing the caller's `fetch`/`XMLHttpRequest` response, ignores empty/`pot`-rejected bodies, ignores non-English and `tlang` payloads, ignores mismatched `videoId` responses, and sends zero translation requests.
  - On-demand trigger selects manual English over ASR English, falls back to ASR English when no manual track exists, reports unavailable when only non-English tracks exist or on Shorts/non-watch pages, reuses already-buffered payloads, and triggers the player's own caption selection when not yet buffered without issuing standalone caption `fetch` requests.
  - Simulated SPA navigation (`yt-navigate-finish` / `videoId` change to a new video or `/shorts/*`) immediately discards buffered caption data and active state from the previous video and rejects late responses for the old `videoId` so nothing leaks to the new video.
  - Content-script invalidation disconnects listeners, cancels pending waits, clears capture state, and restores/deactivates passive hooks with no residual side effects.
  - Manifest verification (`pnpm check:zip`, tightened to enforce exact `permissions` as well as exact `host_permissions`) and full suite (`pnpm verify`: `lint`, `compile`, `test`, `check:zip`) pass with exit code 0, zero extra permissions/host permissions beyond `storage`, `scripting`, `activeTab`, and `https://openrouter.ai/*`, and zero regressions to existing webpage translation and storage-boundary checks.
- Prior art: existing content-script lifecycle and invalidation tests, the content-script storage-boundary test, and the built zip/manifest verification check.
- Manual checks after merge:
  - Prerequisite: build the unpacked Chrome extension (`pnpm build` / `pnpm verify`), load `.output/chrome-mv3` unpacked in Chrome, and open Chrome DevTools on `https://www.youtube.com`.
  - Verification steps (owner: Lester): open one YouTube video with manual English captions and one YouTube video with auto-generated English captions, trigger caption capture via the documented page-to-content-script trigger, confirm clean timestamped English cues are returned (natural cues for manual, sentence-merged cues for ASR), then navigate in the same tab to another video and confirm previous captions are cleared and never leaked to the new video.
  - Expected evidence: record the tested video IDs (manual English, ASR English, and navigation target) and observed console/test verification notes on Issue #4.

## Out of Scope

- Track-selection priority logic and `json3` manual/ASR parsing implementation itself (covered by `specs/2026-12-15/youtube-caption-parser.md`).
- OpenRouter translation requests, subtitle translation prompts, and IndexedDB cache changes (covered by the next issue in this chain).
- YouTube player control bar button, bilingual subtitle overlay, and lookahead translation scheduling.
- Non-English source caption tracks (such as Japanese or Korean).
- YouTube Shorts and embedded YouTube iframes on third-party sites.
- Adding new Chrome extension permissions or host permissions beyond the existing manifest.
