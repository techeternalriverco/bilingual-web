Status: in_progress
# 04: Exclude YouTube subtitle UI from webpage translation and document rules

**What to build:** Exclude the injected YouTube bilingual subtitle overlay and player control bar toggle button from webpage paragraph collection and hover targeting so webpage translation (`Alt+A`, popup, floating button, and hover) on YouTube never collects, wraps, or translates them and webpage restore leaves them intact, verify all new UI strings live in `utils/messages.ts` in English, and document the YouTube bilingual subtitle behavior and explicit `siteRules` carve-out in `docs/behavior.md`.

**Source:** `specs/2026-12-15/youtube-subtitles.md` (`https://github.com/techeternalriverco/bilingual-web/issues/6`)

**Covers:** `#6`

**Blocked by:** 03

- [x] Webpage paragraph collection and hover targeting skip both the injected bilingual subtitle overlay host (and its descendants) and the injected YouTube player toggle button (and its descendants), using CSS `:not(...)`-compatible selectors in the shared exclusion list.
- [x] Automated regression tests verify webpage translation on YouTube (floating button, `Alt+A`, popup, and hover) never collects or translates the bilingual subtitle overlay or player button, webpage restore leaves both intact, and all new UI text is English and defined in `utils/messages.ts`.
- [x] `docs/behavior.md` documents the YouTube player toggle button (default OFF, plain TypeScript, exact English labels/tooltips in `utils/messages.ts`, API key gate), English-on-top / translation-below Shadow DOM overlay (`bilingual` vs `translationOnly` keeping English visible while pending, responsive width sizing, native `.ytp-caption-window-container` visual hiding and restoration), lookahead translation scheduling (180 s / 40-cue forward window, up to 20-cue batches with video title and up to 3 preceding context lines via `subtitle` mode, `seeked` reprioritization and stale batch discard, failed-batch settlement, live `targetLanguage`/`model` reset), same-tab video-switch reset and invalidation cleanup, webpage coexistence exclusions, and the explicit `siteRules` exception (documented both in the YouTube bilingual subtitles section and cross-referenced in `Site rules` so no rules contradict).

**Validation results:** `pnpm test utils/paragraph-collector.test.ts utils/page-display.test.ts utils/youtube-subtitles.test.ts utils/youtube-overlay.test.ts` passed (96 tests). Inspected `docs/behavior.md` for the complete player contract and site-rule exception. `pnpm compile` and `pnpm lint` passed.

**Validation:**
- `pnpm test utils/paragraph-collector.test.ts utils/page-display.test.ts <coexistence/messages regression test file>` — verifies webpage paragraph collection and hover targeting skip the subtitle overlay and player button, webpage restore preserves them, CSS exclusion selectors stay valid, and all new UI text is English and defined in `utils/messages.ts`.
- `pnpm compile` — verifies TypeScript types check cleanly.
- `pnpm lint` — verifies Biome formatting and linting pass with no disallowed comments.
- Inspect `docs/behavior.md` to confirm all required YouTube bilingual subtitle rules and the `siteRules` carve-out are accurately documented without contradictions.
