Status: in_progress
# 01: Dual-tile YouTube subtitle button icon

**What to build:** Replace the YouTube watch-page bilingual subtitle toggle button's monochrome white-outline icon with the approved V3 two-tone overlapping bilingual tiles inline `<svg>` icon (upper-left warm-white `#F8FAFC` tile with dark `#18181B` vector `"A"` and lower-right amber-gold `#F59E0B` tile with dark `#18181B` vector `"文"`, separated by a transparent overlap cutout on a transparent canvas), while preserving the active red underline (`inset 0 -3px #f33`), button placement, accessibility attributes, tooltips, `siteRules` carve-out, and webpage translation exclusions.

**Source:** `specs/2026-12-19/youtube-subtitle-icon.md`

**Covers:** #1, #2

**Blocked by:** None (can start immediately)

- [x] The YouTube watch-page bilingual subtitle `.ytp-button` renders an inline `<svg>` constructed cleanly via SVG DOM APIs (never `innerHTML`) with `viewBox="0 0 36 36"` and `aria-hidden="true"`.
- [x] The inline `<svg>` matches the approved V3 geometry, colors, corner radii, stroke widths, and transparent overlap cutout mask (`#bw-v3-cut`) specified in `specs/2026-12-19/youtube-subtitle-icon.md`: upper-left `#F8FAFC` rounded tile with dark `#18181B` vector `<path>` for `"A"` inside the masked group, and overlapping lower-right `#F59E0B` rounded tile with dark `#18181B` vector `<path>` for `"文"`.
- [x] The inline `<svg>` uses pure vector `<path>` elements for `"A"` and `"文"` with no `<text>` elements and no opaque dark or black outer background rectangle baked onto the canvas.
- [x] Toggling bilingual subtitles ON still applies the active red underline (`box-shadow: inset 0 -3px #f33`) and clears it when toggled OFF.
- [x] Existing button placement next to `.ytp-subtitles-button` inside `.ytp-right-controls`, `aria-label="Bilingual subtitles"`, `aria-pressed` toggling, tooltips, `siteRules` carve-out, single-instance deduplication/cleanup, and webpage translation exclusions remain unchanged.

**Validation:**
- `pnpm vitest run utils/youtube-subtitles.test.ts` — verifies the rendered dual-tile SVG structure and attributes (tiles, colors, mask cutout, vector paths, no `<text>`, no opaque outer background), active red underline on toggle, and all existing button placement, accessibility, tooltip, `siteRules`, and webpage exclusion behaviors.
- `pnpm compile` — verifies TypeScript types across the codebase.
- `pnpm lint` — verifies Biome lint and formatting compliance.

**Validation results:**
- `pnpm vitest run utils/youtube-subtitles.test.ts`: 38 passed. The new SVG test failed on the wireframe icon and passed after replacement. The existing toggle flow also checks the active underline and its removal.
- `pnpm compile`: passed.
- `pnpm lint`: passed (104 files).
- Full verification belongs to the merge stage. Lester's live Chrome visual check remains pending after merge.
