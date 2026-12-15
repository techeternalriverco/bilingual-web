Status: in_progress
# 04: Enforce exact manifest permissions and document rules

**What to build:** Tighten the built Chrome extension zip verification so it rejects any extra `permissions` beyond `storage`, `scripting`, and `activeTab` (alongside exact `host_permissions` `https://openrouter.ai/*`), and document all YouTube English caption capture, track-selection priority, ASR merging, trigger protocol, SPA reset, and invalidation cleanup rules in `docs/behavior.md`.

**Source:** `specs/2026-12-15/youtube-caption-capture.md` (`https://github.com/techeternalriverco/bilingual-web/issues/4`)

**Covers:** #5

**Blocked by:** 03

- [x] Updates `pnpm check:zip` verification so `manifest.permissions` must contain exactly `storage`, `scripting`, and `activeTab` (no extra or missing entries) alongside exact `host_permissions` (`https://openrouter.ai/*`), while preserving existing checks (manifest version, package version match, `content-scripts/content.js`, and Lucide ISC license notice) and confirming the built manifest includes the `MAIN`-world `https://www.youtube.com/*` `document_start` content script.
- [x] Updates `docs/behavior.md` under Extension surfaces to document the `MAIN`-world content script on `https://www.youtube.com/*` at `document_start` (top frame only, no new install-time permissions or host permissions), its invalidation cleanup, and the reload note that caption capture requires a page reload after invalidation or on-demand isolated-world re-injection.
- [x] Adds a dedicated YouTube English caption capture section in `docs/behavior.md` documenting passive `MAIN`-world `/api/timedtext` (`json3`) interception without standalone caption `fetch` or translation requests, strict English track-selection priority (manual `en`/`en-*` first, ASR `en`/`en-*` second, exact `en` preferred, non-English and `tlang` tracks ignored, explicit unavailable fallback), manual `json3` parsing and ASR sentence merging rules (punctuation, speech pause, character/duration caps, zero dropped words, accurate monotonic timestamps), the `window.postMessage` trigger protocol (`requestEnglishCaptions` and `getCaptionState`), SPA navigation reset on `yt-navigate-finish` / `videoId` changes, excluded surfaces (Shorts, embedded iframes, non-English tracks), and invalidation cleanup.
- [x] `pnpm check:zip` passes against the freshly built extension archive and confirms zero new install-time permissions or host permissions were added.

**Validation:** Run `pnpm check:zip` to verify the built `manifest.json` permissions, host permissions, content scripts, and Lucide license notice, `pnpm compile` to verify TypeScript types, and `pnpm lint` to verify Biome formatting and lint rules.

**Results:** `pnpm test scripts/check-zip.test.mjs` passed (2 tests against synthetic archives). `pnpm check:zip`, `pnpm compile` and `pnpm lint` passed. The built manifest lists only storage, scripting, activeTab and the OpenRouter host, and registers youtube.js in MAIN at document_start with all_frames false.
