Status: in_progress
# 02: Translation-only mode keeps nested containers visible

**What to build:** In translation-only mode, a translated paragraph hides only its own original text and inline content. A listed element nested in it (any tag on the paragraph list, old or new) stays displayed with everything inside it, and so does an inline element of the paragraph that contains a listed element (such as a `span` wrapping a `figure`), while the paragraph's own original text outside every listed element is still hidden. X units keep hiding their whole original. In bilingual mode a translation under `details`, `figure`, `section`, or `article` starts one blank line below the original, and a translation under `summary`, `ul`, `ol`, `dl`, `table`, or `caption` keeps tight spacing. Any extension-owned wrapper or mark used for this is removed by switching to bilingual and by restore, so restore leaves `body.innerHTML` byte-for-byte as before. `docs/behavior.md` Display modes and Insertion and restore describe the rule, any new wrapper or hiding rule, and the spacing.

**Source:** `specs/2026-12-04/keep-structural-containe.md`

**Covers:** #3, #4, #5

**Blocked by:** 01

- [x] In translation-only mode, a `figure` or `details` nested in a translated paragraph is still displayed and shows its own translations, while the paragraph's original own text is hidden (Brief Acceptance 3).
- [x] In translation-only mode, `<li><span>Click:<figure>…</figure></span></li>` hides the original `Click:` but keeps the `figure` and its content displayed.
- [x] A nested `ul` inside a translated `li` stays displayed in translation-only mode.
- [x] Inside an X unit, translation-only mode still hides the whole original, nested wrappers included; existing X tests pass unedited.
- [x] In bilingual mode, a `summary` shows its own translation with tight spacing, and translations under `details`, `figure`, `section`, and `article` start one blank line below the original.
- [x] After restore, `body.innerHTML` for the markup in Brief Acceptance 1 and 2 is byte-for-byte what it was before translating, in bilingual mode, in translation-only mode, and after switching between them (Brief Acceptance 4).
- [x] `docs/behavior.md` Display modes (Bilingual, Translation-only, and Rendering) and Insertion and restore (host marks) state the new behaviour, spacing, and any new wrapper or hiding rule.

**Validation:** `npx vitest run utils/page-display.test.ts utils/page-translator.test.ts` (display, spacing, and restore behaviour), `npm run compile` (types).

**Results:** 401 tests passed across both files, including unchanged X and page-region tests, and typecheck passed. The inline-wrapper visibility, late structural insertion, and blank-line spacing checks failed before their fixes and passed afterward. The live GeFeiSites Chrome check (Brief Acceptance 6) is deferred until after merge.
