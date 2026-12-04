Status: in_progress
# 01: Structural containers are their own paragraphs

**What to build:** The fixed paragraph tag list gains `details`, `summary`, `figure`, `section`, `article`, `ul`, `ol`, `dl`, `table`, and `caption`. Text inside any of them is collected as its own paragraph or paragraphs and is never merged into the source text of an enclosing paragraph; a listed container with non-empty own text (such as a `summary`, or a `figure` with bare inline text) is itself a paragraph. Page collection, content added later, and hover targeting (the nearest listed ancestor of the hovered element) all follow the new list. X units and page-region skipping behave exactly as today. `docs/behavior.md` Paragraphs, Hover translation, and Page regions sections state the new list and rule.

**Source:** `specs/2026-12-04/keep-structural-containe.md`

**Covers:** #1, #2

**Blocked by:** None (can start immediately)

- [ ] Given `<div>Progress<details><summary>Step 1</summary><div>Body</div></details></div>`, page translation collects `Progress`, `Step 1`, and `Body` as three separate paragraphs, and the outer paragraph's source text does not contain `Step 1` (Brief Acceptance 1).
- [ ] Given `<li>Click:<figure><span>dash.example.com</span><div>Mock</div></figure></li>`, the `li` paragraph's source text is exactly `Click:`; `dash.example.com` and `Mock` are their own paragraphs (Brief Acceptance 2).
- [ ] A `table` with a `caption` collects the caption as its own paragraph, and a table's caption text is never part of another paragraph's source text.
- [ ] Hovering the text of a `summary` translates the `summary` alone.
- [ ] Content added later that contains structural containers is collected by the same rules.
- [ ] Every existing X and page-region test passes without being edited (Brief Acceptance 5).
- [ ] `docs/behavior.md` Paragraphs lists the new tags and states that structural containers are never merged into an enclosing paragraph; Hover translation and the Page regions line about paragraph tags agree with it.

**Validation:** `npx vitest run utils/paragraph-collector.test.ts utils/page-translator.test.ts utils/site-content.test.ts` (collection, hover, X, and page-region behaviour), `npm run compile` (types).

**Results:** 429 tests passed across the three files, including unchanged X and page-region tests, and typecheck passed. The new collection and dynamic-content regressions failed before the corresponding tags were added; the summary hover check passes with the shared tag list.
