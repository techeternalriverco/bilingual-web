Status: completed
# 04: Per-segment spinner, error and Retry

**What to build:** Inside a segmented post's copy, a segment waiting for its translation shows a spinner under its original paragraph after 300 ms; a segment whose request failed or whose reply is missing shows an inline error with Retry under its own paragraph, and Retry re-sends that segment only. One failed segment never hides the others. When no segment shows a spinner, an error, or a differing translation any more (for example every reply came back unchanged after a spinner appeared, including after Retry), the copy and the post attribute are removed and the post looks exactly as in 0.8.0, with its segments still counted as handled.

Follow the Spec's Implementation Decisions: Requests (missing reply or failed request per segment; Retry per segment), The bilingual copy (the copy appears on a segment's first spinner, error, or differing translation, and is removed when none remain).

**Docs:** update `docs/behavior.md` Pending spinner, Errors, and Retry (per segment, inside the copy).

**Source:** `specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.md` (User Story 12; Implementation Decisions: Requests, The bilingual copy; Testing Decisions: Errors and spinners, Not segmented). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate X Posts Paragraph by Paragraph.md` (Acceptance 1, 5).

**Blocked by:** 02 (Bilingual copy for multi-paragraph X posts).

- [x] A spinner appears under a waiting segment after 300 ms and is replaced by its translation.
- [x] A failed batch shows an inline error under each affected segment; a reply missing one segment shows an error under that segment only.
- [x] Retry re-sends that segment only (the `translate` stub receives exactly that segment's text) and renders its translation in place.
- [x] A post whose spinner appeared and whose segments all come back unchanged (directly or after Retry) ends with no copy, no post attribute, and no translated or unit attributes.
- [x] Restore with a spinner or error showing leaves `body.innerHTML` byte-for-byte.
- [x] Existing spinner, error, and Retry tests pass unchanged.
- [x] `docs/behavior.md` Pending spinner, Errors, and Retry describe per-segment behaviour.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts`: spinner, error, Retry, copy-removal, and restore tests pass.

**Validation results:** `pnpm compile` and the page translator suite passed (348 tests). Tests cover timed spinners, failed and partial replies, targeted Retry, unchanged-result cleanup, and restore with feedback visible.
