Status: ready_for_planning
# YouTube subtitle button icon

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/8`

## Problem Statement

On YouTube watch pages (`https://www.youtube.com/watch?v=<videoId>`), the bilingual subtitle toggle button currently renders a monochrome white wireframe outline (`fill="currentColor"`) inside YouTube's dark control bar pill. Compared with YouTube's solid-white native CC icon right beside it, the hollow outline has weaker visual weight and does not immediately communicate bilingual translation at a glance.

## Solution

Replace the YouTube watch-page bilingual subtitle button's inline `<svg>` graphic with the approved V3 two-tone overlapping bilingual tiles icon—an upper-left warm-white (`#F8FAFC`) tile with a dark charcoal (`#18181B`) vector `"A"` and a lower-right amber-gold (`#F59E0B`) tile with a dark charcoal (`#18181B`) vector `"文"`, separated by a transparent overlap cutout on a transparent canvas—while preserving all existing button placement, states, accessibility attributes, active red underline, tooltips, and webpage translation exclusions.

## User Stories

1. As a YouTube viewer, I want the bilingual subtitle toggle button in the YouTube player control bar to display the approved two-tone overlapping bilingual tiles icon (`#F8FAFC` `"A"` tile and `#F59E0B` `"文"` tile with a transparent cutout on a transparent canvas), so that I can immediately distinguish it from YouTube's native CC button across normal, theater, and fullscreen player views.
2. As a YouTube viewer, I want the bilingual subtitle toggle button to preserve its active red underline (`inset 0 -3px #f33`), placement beside YouTube's native CC button, accessibility attributes, tooltips, `siteRules` carve-out, and webpage translation exclusions, so that updating the icon introduces no behavior regressions.

## Implementation Decisions

- **Inline SVG icon contract.**
  - Render the icon as an inline `<svg>` inside the existing `.ytp-button` bilingual subtitle toggle element, preserving `viewBox="0 0 36 36"` and `aria-hidden="true"`.
  - Construct the inline SVG strictly with SVG DOM APIs; never use `innerHTML`.
  - Keep the outer icon canvas transparent: do not bake an opaque dark or black outer background (such as `#0F0F0F`) into the SVG.
  - Render `"A"` and `"文"` as pure vector `<path>` geometry with `#18181B` strokes; never use `<text>` elements or system font rendering.
  - Preserve the transparent cutout gap between the upper-left `#F8FAFC` tile and the overlapping lower-right `#F59E0B` tile so YouTube's translucent dark control bar shows cleanly between them.
  - Match the approved V3 asset geometry, colors, stroke widths, corner radii, and cutout mask. The snippet below is inlined from the approved issue asset because it specifies the exact vector coordinates and mask cutout more precisely than prose can:

    ```svg
    <svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 36 36" aria-hidden="true">
      <defs>
        <mask id="bw-v3-cut">
          <rect width="36" height="36" fill="#FFFFFF"/>
          <rect x="13.8" y="13.3" width="17.4" height="17.4" rx="4.4" fill="#000000"/>
        </mask>
      </defs>
      <g mask="url(#bw-v3-cut)">
        <rect x="5.5" y="6.5" width="15" height="15" rx="3.2" fill="#F8FAFC"/>
        <path d="M10.2 17.8 L13 10.2 L15.8 17.8 M11.1 15.6 H14.9" fill="none" stroke="#18181B" stroke-width="1.9" stroke-linecap="round" stroke-linejoin="round"/>
      </g>
      <rect x="15.5" y="15" width="15" height="15" rx="3.2" fill="#F59E0B"/>
      <path d="M23 18.2 V19.9 M19.2 20.1 H26.8 M25.1 20.1 Q23.8 24.3 19.4 26.7 M20.9 21.4 Q22.8 24.5 26.6 26.7" fill="none" stroke="#18181B" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"/>
    </svg>
    ```

- **Preserved button behavior and product rules.**
  - Keep existing button placement next to `.ytp-subtitles-button` inside `.ytp-right-controls`, single-instance deduplication, and cleanup on navigation or content script invalidation unchanged.
  - Keep `aria-label="Bilingual subtitles"`, `aria-pressed` state toggling, active indicator (`box-shadow: inset 0 -3px #f33` when ON, cleared when OFF), English tooltips from `utils/messages.ts`, trusted-click activation, `siteRules` carve-out, and webpage translation exclusions unchanged, matching `docs/behavior.md` (`YouTube bilingual subtitles`).
  - Leave `docs/behavior.md` unchanged unless any documented behavior conflicts with this icon replacement (the current `YouTube bilingual subtitles` section does not prescribe the old wireframe icon).

## Testing Decisions

- Test external, user-observable DOM and behavior only, not internal helper structure:
  - Inspect the rendered YouTube subtitle button `<svg>` to verify it keeps `viewBox="0 0 36 36"` and `aria-hidden="true"`, renders the `#F8FAFC` upper-left tile, `#F59E0B` lower-right tile, transparent overlap cutout mask, and `#18181B` vector `<path>` glyphs for `"A"` and `"文"` without `<text>` elements or an opaque outer black background, and still applies `inset 0 -3px #f33` when toggled ON.
  - Verify existing button placement next to `.ytp-subtitles-button` inside `.ytp-right-controls`, `aria-label="Bilingual subtitles"`, `aria-pressed` toggling, tooltips, `siteRules` carve-out, and webpage translation exclusions remain intact, and that `pnpm verify` exits with code 0.
- Prior art: existing Vitest + jsdom suites in the repository covering YouTube bilingual subtitles and webpage translation exclusions.
- No new end-to-end tests are planned (none were requested in the issue).
- Manual checks after merge:
  - **Owner:** Lester.
  - **Prerequisites:** Build and load the unpacked extension in Chrome and open a YouTube watch page (`https://www.youtube.com/watch?v=<videoId>`).
  - **Check & expected evidence:** Inspect the bilingual subtitle button in normal, theater, and fullscreen views in both OFF and ON (red underline) states, confirming the V3 dual-tile icon aligns cleanly with YouTube's native CC and Settings buttons with crisp transparent separation and no clipping, and record the pass/fail result (or screenshot) on the issue.

## Out of Scope

- Any changes to the webpage right-edge floating translate button (Lucide `languages` icon), extension toolbar icon, popup UI, or options page UI.
- Any changes to YouTube bilingual subtitle click handling, English UI copy (`utils/messages.ts`), translation scheduling, subtitle overlay styling, ad auto-hide, control-bar clearance, or `siteRules` behavior.
- Adding muted/desaturated OFF-state styling or new user-configurable icon/appearance settings.
- Guarantees of increased usage or click-through rates.
