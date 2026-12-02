Status: completed
# 05: Rebuild on "Show more", hover, and X post docs

**What to build:** When X replaces a segmented post's text, as "Show more" does, the copy and the post attribute are removed and the post is re-collected and re-segmented from the new text, so one copy shows each new paragraph once with no stale or duplicated paragraph; unchanged segments come from the cache. The copy's own insertion and updates never trigger change detection. Hover over a multi-paragraph post (on the post text, not the copy) translates it through the same segmented path, and hover is no worse than 0.8.0. `docs/behavior.md` no longer states that an X post is always translated as one piece.

Follow the Spec's Implementation Decisions: Change detection, Hover, Restore, Docs. Use the live "Show more" shape (button inside the post-text element after the text and a whitespace-only text node; expanding replaces the text in place in the same element and removes the button; see `utils/testing/x-new-timeline.html`). Record any hover gap with the `backlog` skill instead of blocking on it.

**Docs:** update `docs/behavior.md` Dynamic content and change detection (rebuild after "Show more"), Site content (the "Show more" visibility rule holds in bilingual mode too), Translation cache (segment texts miss the old whole-post entries once; nothing is cleared), Hover translation (segmented path), and replace every remaining 0.6.0 statement that an X post is always translated as one piece.

**Source:** `specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.md` (User Stories 14, 16, 20, 21, 23; Implementation Decisions: Change detection, Hover, Restore, Docs; Testing Decisions: Show more). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate X Posts Paragraph by Paragraph.md` (Acceptance 6, 7).

**Blocked by:** 02 (Bilingual copy for multi-paragraph X posts); 04 (Per-segment spinner, error and Retry): rebuild must discard per-segment pending timers, spinners, and errors.

- [x] Replacing the post's text in place (short text with a "Show more" button, then the full multi-paragraph text without it) rebuilds one copy from the new text, each new paragraph once, no stale paragraph.
- [x] A single-paragraph truncated post that expands into several paragraphs becomes segmented; a segmented post whose new text has one paragraph returns to 0.8.0 single translation.
- [x] Inserting, updating, and removing the copy never triggers a re-request (the `translate` stub call count stays put).
- [x] Re-segmented unchanged segments are served from the cache (no second request for their text).
- [x] Hover with the modifier over a multi-paragraph post's text produces the segmented copy; hover over the copy does nothing.
- [x] Restore after a rebuild leaves `body.innerHTML` byte-for-byte.
- [x] Existing changed-text and hover tests pass unchanged.
- [x] `docs/behavior.md` no longer says every X post is collected and translated as one paragraph (Site content's "collected as one paragraph" sentence and similar now name the segmented case); the doc sections above describe the new behaviour.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts utils/translation-service.test.ts`: Show more rebuild, re-segmentation, no self-trigger, cache, hover, and restore tests pass.
- `grep -n -i 'segment' docs/behavior.md`: the segmented X post behaviour appears in Site content, Dynamic content, Translation cache, and Hover translation.

**Validation results:** `pnpm compile` and the page translator and translation service suites passed (388 tests). The segmenter and collector suites passed (51 tests). `grep` confirmed the updated behavior sections. The logged-in Ego lite walkthrough is deferred until after merge, as required by the Spec.
