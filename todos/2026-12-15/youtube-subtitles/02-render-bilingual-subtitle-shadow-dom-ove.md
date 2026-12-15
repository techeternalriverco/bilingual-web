Status: in_progress
# 02: Render bilingual subtitle Shadow DOM overlay and hide native CC

**What to build:** A plain-TypeScript Shadow DOM bilingual subtitle overlay mounted inside `.html5-video-player` that displays English original on top and translated text below with semi-transparent dark background, white text, and responsive font sizing across player widths, updates live for playback time, arriving translations, and `displayMode` (`bilingual` vs `translationOnly` keeping English visible while pending), and visually hides YouTube's native `.ytp-caption-window-container` while active without turning off the underlying caption stream, restoring it cleanly on OFF or cleanup.

**Source:** `specs/2026-12-15/youtube-subtitles.md` (`https://github.com/techeternalriverco/bilingual-web/issues/6`)

**Covers:** `#5`

**Blocked by:** None (can start immediately)

- [x] Mounting creates at most one Shadow DOM overlay host element directly inside `.html5-video-player` (removing any stale overlay host first) using plain TypeScript with no React imports, rendering reliably in normal, theater, and fullscreen player containers without intercepting video pointer events (`pointer-events: none`).
- [x] Active cues at `video.currentTime` (`startMs <= currentTimeMs && currentTimeMs < endMs`) render with semi-transparent dark background, white text, and responsive font size scaling with `.html5-video-player` width; when no cue is active, the subtitle box is hidden.
- [x] Cue text and translations are inserted strictly through DOM text APIs (never `innerHTML`).
- [x] In `bilingual` mode, the overlay displays English original on top and translated text below once available (showing English on top while still pending).
- [x] In `translationOnly` mode, the overlay displays only the translated text once available (hiding English) and keeps English visible while the active cue is still translating (pending).
- [x] Changing `displayMode` or receiving a translation for the active cue updates the rendered overlay immediately without waiting for the next `timeupdate` and without triggering new translation requests.
- [x] While active, YouTube's native `.ytp-caption-window-container` inside `.html5-video-player` is visually hidden (including if it appears dynamically while active) without turning off YouTube's underlying caption stream.
- [x] Turning OFF or disposing cleanly removes the Shadow DOM overlay host, detaches observers and listeners, and restores native `.ytp-caption-window-container` visibility with no leftover extension attributes or hiding styles.

**Validation results:** `pnpm test utils/youtube-overlay.test.ts` passed (2 tests, including container-relative sizing rules; visual checks remain manual). `pnpm compile` and `pnpm lint` passed.

**Validation:**
- `pnpm test <overlay test file>` — verifies Shadow DOM mounting inside `.html5-video-player`, English-on-top / translation-below layout in `bilingual` mode, `translationOnly` hiding English once translated while keeping English visible when pending, live `displayMode` and translation updates, empty/hidden state outside cue windows, responsive font scaling with player width, plain-text insertion safety, native `.ytp-caption-window-container` hiding (existing and dynamically added) without disabling captions, and full cleanup/restoration.
- `pnpm compile` — verifies TypeScript types check cleanly.
- `pnpm lint` — verifies Biome formatting and linting pass with no disallowed comments.
