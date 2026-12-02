Status: completed
# 02: Bilingual copy for multi-paragraph X posts

**What to build:** The tracer bullet. On x.com in bilingual mode, toggling Translate page on a post with two or more paragraphs sends one paragraph per segment and shows, inside the post, one extension-owned bilingual copy: each original paragraph (cloned links with href and original color, emoji, line breaks) followed by its own translation, in order, while the post's original children are hidden by an attribute and CSS. X's own nodes are never edited, moved, wrapped, split, or removed. Restore removes the copy and the attribute so `body.innerHTML` is byte-for-byte as before. Single-paragraph posts, posts in the target language, posts whose segments all come back unchanged, X Articles, and generic pages behave as in 0.8.0.

Follow the Spec's Implementation Decisions exactly: Which units, Segments, Requests, The bilingual copy (insertion before the first excluded child following the text, such as X's "Show more" button, else as last child; the hiding rule exempts the copy and excluded content; a non-whitespace bare text child disables segmentation for that post; the copy carries an attribute in the excluded set so it is never collected, never counts as post text, and is ignored by hover), Restore. Language detection stays per post; a post is registered, observed, and handled once; each segment with own text gets its own id through the existing batcher and cache; an unchanged segment reply shows nothing under that segment; the copy appears only once a segment shows a differing translation (per-segment spinner, error, and Retry rendering, and the copy appearing on a spinner or error, are Ticket 04; this Ticket's tests cover successful and unchanged replies only). When no segment shows a differing translation the copy and post attribute are absent and no translated or unit attributes are left.

**Docs:** update `docs/behavior.md` Site content and Paragraphs (an X post with two or more paragraphs is split at blank lines into segments, each sent as its own paragraph), Viewport gating (a post is registered once, its segments are sent), and Insertion and restore (the bilingual copy, its position before trailing excluded controls, hidden originals for segmented posts; single-paragraph posts unchanged).

**Source:** `specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.md` (User Stories 1–8, 13, 15–20; Implementation Decisions: Which units, Segments, Requests, The bilingual copy, Restore, Unchanged, Docs; Testing Decisions: Segments, Blank-line robustness, Links, Restore and no text-node edits, Not segmented, Show more control, Regression). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate X Posts Paragraph by Paragraph.md` (Acceptance 1, 2, 3, 5, 7).

**Blocked by:** 01 (Segment X post text at blank lines): the segmenter and fixture.

- [x] Captured post: toggling sends exactly 11 paragraphs, one per segment, in order, with link markers in place; the copy shows each original paragraph followed by its own translation, in order.
- [x] A stub reply that adds or removes blank lines inside one segment's translation still renders every translation under its own original paragraph.
- [x] Each @mention in the copy's originals and translations is a link with the original `href`; translation links keep the original link color; emoji are kept.
- [x] The post-text element carries the new attribute and its original children are hidden in bilingual mode; the copy is visible.
- [x] X's own text nodes keep identity and `nodeValue` throughout translation and after restore; `body.innerHTML` after restore equals the value before toggling.
- [x] Truncated post (text, whitespace-only text node, "Show more" button): the copy sits before the button, the button stays visible, and clicking it reaches X's own listener.
- [x] Not segmented, exactly as 0.8.0: a single-paragraph post, a post in the target language, a post whose segments all return unchanged, a post whose text element has a non-whitespace bare text child.
- [x] Every existing single-paragraph X post, X Article, and generic page test passes unchanged.
- [x] `docs/behavior.md` sections above describe the new behaviour.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts utils/paragraph-collector.test.ts utils/page-display.test.ts utils/site-content.test.ts`: segmented-post, robustness, links, restore, text-node identity, Show more control, not-segmented, and regression tests pass.
- `grep -n -i 'segment' docs/behavior.md`: the segmented behaviour is documented.

**Validation results:** `pnpm compile` passed; the four focused suites passed (415 tests), including the unchanged single-paragraph, X Article, and generic-page regressions; `grep` confirmed the updated documentation.
