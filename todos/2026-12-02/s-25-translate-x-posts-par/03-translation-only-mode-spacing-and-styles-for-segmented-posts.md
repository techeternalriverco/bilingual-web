Status: completed
# 03: Translation-only mode, spacing and styles for segmented posts

**What to build:** Segmented X posts follow every display setting. In translation-only mode the copy shows only the translations, one per paragraph, in order, and a segment with no differing translation (for example a URL-only line) shows its original segment instead; the post's original children stay hidden. In bilingual mode one blank line separates consecutive segment groups (matching X's paragraph gap) and the existing blank-line spacing sits between a paragraph and its translation; in translation-only mode one blank line separates consecutive translations. The grey and dashed-underline styles apply to every segment translation. Mode and style changes apply live to segmented posts, as on other pages.

Follow the Spec's Implementation Decisions: Display modes and styles, The bilingual copy (hiding in both display modes).

**Docs:** update `docs/behavior.md` Display modes (both modes for segmented posts, segment spacing, unchanged segments in translation-only) and Translation styles if it names where styles apply.

**Source:** `specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.md` (User Stories 9, 10, 11; Implementation Decisions: Display modes and styles; Testing Decisions: Translation-only, Spacing). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate X Posts Paragraph by Paragraph.md` (Acceptance 4).

**Blocked by:** 02 (Bilingual copy for multi-paragraph X posts): the copy this Ticket styles.

- [x] Translation-only: only the translations show, one per paragraph, in order; an unchanged segment shows its original segment; the post's original children are hidden.
- [x] Spacing: one blank line between consecutive segment groups in bilingual mode and between consecutive translations in translation-only mode (asserted through the rendered copy's styles).
- [x] Grey and dashed-underline styles apply to every segment translation.
- [x] Switching mode and style while translated updates segmented posts live, in both directions.
- [x] Restore after translation-only leaves `body.innerHTML` byte-for-byte.
- [x] Existing display-mode and style tests pass unchanged.
- [x] `docs/behavior.md` Display modes describes segmented posts.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts utils/page-display.test.ts`: translation-only, spacing, styles, live-change, and restore tests pass.

**Validation results:** `pnpm compile` and both focused suites passed (360 tests). Tests cover live display settings, spacing, translated and untranslated segments, legacy Show more, and exact restore.
