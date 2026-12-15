Status: in_progress
# 02: Show notices for missing English captions and en target

**What to build:** Define the new English subtitle status strings in `utils/messages.ts` (`subtitleNoEnglishCaptions`, `subtitleTargetAlreadyEnglish`, and `subtitleReloadTab`) and surface a non-intrusive, pointer-transparent Shadow DOM status notice inside `.html5-video-player` (and mirrored temporarily in the player button tooltip) whenever clicking the bilingual subtitle button hits a video without English captions (or zero displayable cues) or when `targetLanguage === 'en'`, while sending zero OpenRouter requests, keeping native CC unhidden, excluding the notice from webpage translation, and stopping active subtitles cleanly if `targetLanguage` switches to `'en'` live.

**Source:** `specs/2026-12-15/youtube-subtitle-states.md`

**Covers:** #3, #4, #7

**Blocked by:** 01

- [x] `utils/messages.ts` defines the exact English strings `subtitleNoEnglishCaptions` (`"No English captions available for this video."`), `subtitleTargetAlreadyEnglish` (`"Target language is already English."`), and `subtitleReloadTab` (`"Reload this YouTube tab to enable bilingual subtitles."`), while preserving all existing subtitle and error strings.
- [x] Clicking the player button on a video with `no-english-track` or zero displayable cues (`endMs > startMs`) reverts the button to OFF (`aria-pressed="false"`), keeps native `.ytp-caption-window-container` unhidden, sends zero OpenRouter requests, mounts no active subtitle overlay, and shows `messages.subtitleNoEnglishCaptions` in an in-player `role="status"` Shadow DOM notice (using DOM text APIs only) and temporary button `title`.
- [x] Clicking the player button while `hasApiKey === true` and `targetLanguage === 'en'` keeps the button OFF, does not request captions or hide native CC, sends zero OpenRouter requests, and shows `messages.subtitleTargetAlreadyEnglish`; API key gate precedence (`hasApiKey === false` opening options) and failed settings read rollback remain unchanged.
- [x] Switching `targetLanguage` live to `'en'` while bilingual subtitles are ON immediately turns subtitles OFF, stops scheduling, removes the overlay, restores native CC visibility, sends zero OpenRouter requests, and shows `messages.subtitleTargetAlreadyEnglish`.
- [x] Status notices respect `.ytp-autohide` bottom clearance, remain visible during `.ad-showing` so click/settings feedback is never silent, auto-dismiss after 5,000 ms (restoring the button's normal `title`), clear immediately on the next toggle click, navigation/leaving `/watch`, player replacement, invalidation, or superseding live settings changes (such as `hasApiKey` becoming `false` or `targetLanguage` changing away from `'en'`), and are excluded from webpage paragraph collection and hover targeting with stale/cloned copies cleaned up.

**Validation:** `pnpm test utils/youtube-subtitles.test.ts utils/paragraph-collector.test.ts utils/page-display.test.ts` (verifies `utils/messages.ts` copy, zero-request and native-CC-preserved guards for no English captions and `targetLanguage === 'en'` including live changes, 5,000 ms auto-dismiss and clear triggers, `.ytp-autohide` clearance, and webpage translation exclusion); `pnpm compile` and `pnpm lint` (verifies TypeScript compilation, formatting, and lint rules).

**Validation results:** All 111 targeted tests passed. `pnpm compile` and `pnpm lint` passed.
