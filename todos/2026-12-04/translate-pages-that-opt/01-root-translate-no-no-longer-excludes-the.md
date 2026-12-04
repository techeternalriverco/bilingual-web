Status: in_progress
# 01: Root translate=no no longer excludes the page

**What to build:** On a page whose `<html>` or `<body>` element carries `translate="no"`, page translation (popup toggle, `Alt+A`, floating button, `always` site rules, content added later) and hover translation collect and translate the page's paragraphs as on any other page. `translate="no"` on any element inside the body, `.notranslate` anywhere (including on `<html>` and `<body>`), and every other exclusion keep excluding their content exactly as today. The change applies through the one shared exclusion rule, so collection, own text, hover targeting, changed-text re-translation, segmented X post copies, and the display stylesheet all see it. `docs/behavior.md` Paragraphs and Hover sections state the new rule.

**Source:** `specs/2026-12-04/translate-pages-that-opt.md`

**Covers:** #1, #2, #3, #4

**Blocked by:** None (can start immediately)

- [x] With `translate="no"` on `<html>`, a Simplified Chinese paragraph and target language `zh-TW`, page translation inserts a translation under the paragraph.
- [x] With `translate="no"` on `<body>`, page translation inserts translations under its paragraphs.
- [x] An element inside the body with `translate="no"` is not collected and its text is left out of the surrounding paragraph, while sibling paragraphs are translated, including when the root also carries `translate="no"`.
- [x] With `translate="no"` on `<html>`, hovering a paragraph sends it for translation.
- [x] `.notranslate` on `<html>` or on `<body>` still excludes the whole page from page and hover translation.
- [x] Translation-only mode still hides originals and keeps inner `translate="no"` content visible as today on a root-opt-out page.
- [x] `docs/behavior.md` Paragraphs exclusion line and Hover section describe the root exemption and that `.notranslate` on the root still excludes.

**Validation:** `npx vitest run utils/paragraph-collector.test.ts utils/page-translator.test.ts utils/page-display.test.ts` (the new and existing exclusion behaviour), `npm run compile` (types).

**Test seams:** Page toggles and hover events through `createPageTranslator`, checking text sent to the external translation service and translations inserted in the document. Translation-only mode is checked through the visibility of the actual original, excluded, and translated text.

**Validation results:** All 430 tests in the three named Vitest files passed, and `npm run compile` passed. The root opt-out page and hover cases failed when the applicable root was still excluded and passed with the shared exemption. The added cases also cover appended content and segmented X post re-translation; the language detector and translation replies are stubbed at their external boundaries. The live GeFeiSites check in Chrome is deferred until after merge (backlog `2026-12-04-translate-pages-that-opt-01`).
