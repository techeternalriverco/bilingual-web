Status: ready_for_planning
# Match link color in translations

Brief: `briefs/2026-11-11/14-match-link-color-in-translations.md`

## Problem Statement

Links kept in translations render in the body text color, so on X the @mentions, hashtags, cashtags, and URLs in a translated post look like plain black text, unlike the blue links in the original right above. Readers cannot tell what is clickable, and with the grey translation style every link turns grey too.

## Solution

Every link the extension inserts into a translation takes the color the original link actually shows on the page. The color is read from the live original link's computed style and set on the copied link, so it matches whatever way the site colors its links, and it wins over the translation styles: under `grey` only the non-link text turns grey, and under `dashedUnderline` links keep their color too. This applies on every site, every translation path, and both display modes.

## User Stories

1. As a reader on X, I want mentions in a translated post shown in X's link blue, so that I can tell they are clickable.
2. As a reader on X, I want hashtags, cashtags, and URLs in the translation in the same color as in the original, so that the translation matches the post above it.
3. As a reader of an article, I want an ordinary translated link in the same color as its original, so that it still looks like a link.
4. As a reader, I want the color to come from the page itself, so that every site's link color is matched, not just X's.
5. As a reader using the grey style, I want links to keep the original link color while the rest of the translation is grey, so that links stay visible as links.
6. As a reader using the dashed underline style, I want links to keep their original color, so that the style does not hide them.
7. As a reader, I want the same link color on every path (toggle, `always`, content added later, hover, Retry, X re-translation after expansion), so that behaviour is consistent.
8. As a reader in translation-only mode, I want links in the translation colored like the hidden originals, so that the page still looks right.
9. As a reader, I want recovered links (a lost mention appended or placed on its text) colored the same as restored ones, so that all links look alike.
10. As a reader, I want non-link translation text, spinners, and errors unchanged, so that only links change.
11. As a reader, I want restore to leave the page byte-for-byte as before, so that the color rule leaves no trace.
12. As a maintainer, I want `docs/behavior.md` to describe the link-color rule, so that later work keeps it.

## Implementation Decisions

- **Root cause.** X's live post markup (captured in Brief 13 and used as the X fixtures in `utils/testing/x-posts.ts`) colors mention and URL links with an inline `style="color: rgb(…)"` on the `a` itself. Copied links take only `href`, `target`, `rel`, and `class`, so they lose that inline color and inherit the translation's text color.
- **Color source.** The link item gains an optional `color`: the original link's computed `color` (`getComputedStyle(link).color`), read only while the element is still live in the page. The first snapshot of a paragraph reads it (`color: item.color ?? getComputedStyle(item.element).color`); every later snapshot keeps `item.color` and never reads a detached clone, whose computed color is empty. For page translation (toggle, `always`, content added later) the color is therefore read when the paragraph is registered by the page run, not when it is requested; for hover and X change detection it is read when the live paragraph is first snapshotted; Retry reuses the stored item. Computed color is available even while the original is hidden in translation-only mode.
- **Applying it.** Every link built for a translation (restored from a marker, or recovered in place or at the end) gets an inline `color` set to that value with `important` priority (`style.setProperty('color', value, 'important')`), so host-page `a` or class rules that use `!important` cannot override it. (The grey rule targets the translation span, not the link, so any color set on the link already wins over inherited grey.) No other style property is copied, and the original `style` attribute is not copied. If the stored color is empty, no color is set.
- **Styles.** The `grey` rule keeps applying to the translation span, so non-link text stays `#808080`; links show their own color. `dashedUnderline` is unchanged and still underlines the whole translation, links included; only their color is kept. Spinners and errors are unchanged.
- **No hardcoded colors.** No site color value appears in source; tests may use color values in fixtures only.
- **Restore.** Copied links live inside the translation span and are removed with it; nothing is set on host elements.
- **Docs.** `docs/behavior.md` Insertion and restore (the sentences saying copied links take "only `href`, `target`, `rel`, and `class`" gain: plus the original link's computed color as an inline color), and Translation styles (grey and dashed underline keep link color). Also state the known limits below.
- **Known limits (accepted).** The color is a snapshot: a link hovered at the moment of hover translation may carry its `:hover` color; `getComputedStyle` never reports `:visited` colors, and the inline color overrides the copy's own `:visited` styling; a page theme change after translation keeps the old color until restore.

## Testing Decisions

- Good tests assert computed style of inserted DOM, through the jsdom page translator tests with the fake `IntersectionObserver` and a `translate` stub (prior art: the Brief 13 live-markup X tests and the translation style tests using `getComputedStyle`).
- X: with the live `@ASUS` post fixture (inline `style="color: rgb(29, 155, 240)"` on its links), the translated `@ASUS` and URL links' computed `color` equals the original links' computed `color` (assert equality, reading the expected value from the original).
- Non-X: an ordinary link and a URL link colored by a page stylesheet rule (for example `a { color: … }` in a `<style>`), not inline, get translated links whose computed color equals their originals'.
- Grey style: the translated link's computed color equals the original link's, not `rgb(128, 128, 128)`, while the translation span's color is `rgb(128, 128, 128)`.
- Dashed underline: the translated link keeps the original color.
- Paths: toggle, `always`, added content, hover, Retry, and X re-translation after expansion each produce colored links; a recovered (appended) verbatim link is colored too.
- Translation-only mode: the translated link's color equals the hidden original's.
- Restore leaves `body.innerHTML` byte-for-byte.
- Source check (validation step, Brief Acceptance 6): `! git grep -n "29, 155, 240" -- ':!*.test.ts' ':!utils/testing/**' ':!docs' ':!briefs' ':!specs' ':!todos'` exits 0 (no match in shipped source).
- Page-run color: a toggled paragraph's translated link has the original's color (guards against reading the color from a detached clone).
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge (Brief Acceptance 1–3): on x.com, the @dexhorthy post's @aiDotEngineer and @lucasmeijer mentions in the translation match the original's blue; on a non-X page with colored links, translated ordinary and URL links match; with the grey style, only non-link translation text is grey.

## Out of Scope

- Hardcoding any site's link color (Brief Out of scope).
- Copying font weight, hover effects, underline, or other properties beyond color (Brief Out of scope).
- Changing non-link translation text, spinners, or errors; new settings (Brief Out of scope).
- Changing which links are kept, marker handling, or verbatim-link recovery (Brief Out of scope).
- Live tracking of `:hover`, `:visited`, or later theme changes on the original link (known limits above).
