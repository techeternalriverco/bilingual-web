# Match link color in translations

## Goal

Every link inside a translation shows the same color as the original link it was copied from. On X, the @mentions, #hashtags, $cashtags, and URLs in a translated post are X's link blue, just like in the original post text above it, instead of the body text color.

## Why

Brief 13 kept mentions and URLs as working links in X translations, but they render in the body text color (black), so they no longer look like links. Readers cannot tell at a glance what is clickable, and the translation looks inconsistent with the original right above it. This is the last gap before the X translation experience matches the original.

## Scope

- Every translated link on every site takes its color from the original link it came from: @mentions, #hashtags, $cashtags, URLs, and ordinary links whose text was translated.
- This holds on every translation path that inserts links (page toggle, `always`, content added later, hover, Retry, X re-translation after expansion), and in both bilingual and translation-only modes.
- Under the `grey` translation style, links keep the original link color; only the non-link translation text turns grey.
- Under the `dashedUnderline` style, links keep the original link color as well.

## Out of scope

- Hardcoding X's (or any site's) link color value; the color must come from the original link on the page.
- Copying other visual properties of the original link (font weight, hover effects, underline) beyond what is needed for the color to match.
- Changing the color of non-link translation text, spinners, or errors.
- New settings or UI for link color.
- Any change to which links are kept, marker handling, or verbatim-link recovery.

## Acceptance

1. On the X post by @dexhorthy that mentions @aiDotEngineer and @lucasmeijer, both mentions inside the translation render in the same color as the same mentions in the original post text. (manual)
2. On a non-X page whose links have a site-defined color, an ordinary translated link and a URL link in the translation render in the same color as their originals. (manual)
3. With the `grey` style on, the translation's non-link text is grey while its links keep the original link color. (manual)
4. A test confirms that a translated link's computed color equals the original link's computed color when the original's color comes from the way X styles its links (root cause confirmed in X's DOM, not assumed).
5. A test confirms that under the `grey` style the translated link's color is the original link color, not `#808080`.
6. No X color value (for example `rgb(29, 155, 240)`) is hardcoded in source.
7. `docs/behavior.md` describes the link-color rule.
