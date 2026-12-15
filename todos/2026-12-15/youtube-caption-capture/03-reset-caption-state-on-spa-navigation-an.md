Status: in_progress
# 03: Reset caption state on SPA navigation and invalidation

**What to build:** Immediate YouTube SPA navigation reset whenever `yt-navigate-finish` fires or the active watch `videoId` changes, plus complete content-script invalidation cleanup on `ctx.signal` abort that disconnects all listeners, cancels pending waits, clears capture state, and unconditionally tears down the `MAIN`-world bridge with zero residual side effects or regressions to existing webpage translation.

**Source:** `specs/2026-12-15/youtube-caption-capture.md` (`https://github.com/techeternalriverco/bilingual-web/issues/4`)

**Covers:** #3, #4

**Blocked by:** 02

- [x] Listens for `yt-navigate-finish` and detects active watch `videoId` changes (including History API transitions, `popstate`, navigating from video A to video B, or navigating from a watch page to home or `/shorts/*`).
- [x] Immediately clears all buffered raw `json3` payloads in the `MAIN` world and all parsed cues and active capture state in the content script whenever the active `videoId` changes or leaves a watch page, aborts any in-flight capture waits with `{ status: 'unavailable', videoId, reason: 'aborted' }`, and discards late `/api/timedtext` responses belonging to the previous `videoId` so stale captions never leak to the new video.
- [x] On content-script invalidation (`ctx.signal` abort), disconnects all isolated-world message and navigation listeners, cancels all pending capture waits and timers (settling pending requests as `unavailable` with reason `'aborted'`), clears all in-memory capture state, and unconditionally notifies the `MAIN`-world bridge to disconnect its listeners, clear its in-memory buffer, and deactivate/restore its passive `fetch` and `XMLHttpRequest` hooks so no residual listeners, timers, or side effects remain.
- [x] When a replacement isolated-world content script starts on demand in an already-open tab after invalidation without a page reload, YouTube caption capture cleanly reports `{ status: 'unavailable', videoId, reason: 'player-unavailable' }` until the tab reloads, while existing webpage translation continues working normally.
- [x] Automated tests verify simulated SPA navigation to a new `videoId` and to `/shorts/*` discards previous video data and rejects late stale responses without leaking, and verify content-script invalidation disconnects listeners, restores `fetch`/`XMLHttpRequest`, aborts in-flight requests, leaves no residual side effects, and does not regress existing webpage translation lifecycle tests.

**Validation:** Run `pnpm test <capture lifecycle test files> utils/content.test.ts` to verify SPA resets, invalidation cleanup, and existing content-script behavior, `pnpm compile` to verify TypeScript types, and `pnpm lint` to verify Biome formatting and lint rules.

**Results:** `pnpm test utils/youtube-capture.test.ts utils/content.test.ts utils/content-imports.test.ts` passed (45 tests), including A → B → Shorts → A, pending cancellation, and isolated-only invalidation. `pnpm compile` and `pnpm lint` passed.
