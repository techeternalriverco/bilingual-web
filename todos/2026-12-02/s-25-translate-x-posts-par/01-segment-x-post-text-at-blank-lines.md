Status: completed
# 01: Segment X post text at blank lines

**What to build:** A prefactor the later Tickets build on, verifiable on its own: given a collected X post paragraph (own text with `<aN>`/`<eN/>` markers and `\n` line breaks, plus its inline items), produce its paragraph segments in order. The captured live post is added as a test fixture, and collecting it yields 11 segments. Nothing on the page changes yet.

Follow the Spec's Implementation Decisions (Segments, Live markup):

- Split at every run of one or more blank lines; single line breaks stay inside their segment.
- Never place a boundary inside an open link marker (`<aN>…</aN>` spanning a blank line stays in one segment).
- Each segment keeps its marker ids and the post's inline items, so links and emoji resolve with the existing inline-translation builder.
- A segment with no own text (only markers or emoji) is identifiable, so it is never sent.
- A post with one segment is reported as not segmentable.
- The fixture is `specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.fixture.html` copied verbatim to `utils/testing/` (for example `utils/testing/x-new-paragraphs.html`), with a helper next to the existing `utils/testing/x-new.ts` helpers that loads it and sets `white-space: pre-wrap` on the post-text element (jsdom does not compute it from X's classes).

**Source:** `specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.md` (User Stories 2, 4, 22; Implementation Decisions: Live markup, Which units, Segments; Testing Decisions: Fixture, Segments). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate X Posts Paragraph by Paragraph.md` (Acceptance 1, 2).

**Blocked by:** None (can start immediately).

- [x] The fixture file is byte-identical to the Spec's fixture.
- [x] Collecting the fixture's post text through the X unit selector and segmenting it gives exactly 11 segments, in document order, each segment's text matching the corresponding original paragraph, with the @mention link markers in the segments that contain them.
- [x] Unit tests: runs of 2+ blank lines split once; a single `\n` stays inside a segment; a blank line inside an open link marker does not split; marker-only or emoji-only segments are flagged as having no own text; a one-paragraph text yields one segment (not segmented).
- [x] No behaviour change: every existing test passes unchanged.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/paragraph-collector.test.ts` plus the new segmenter test file: segmenter unit tests and the 11-segment fixture test pass.
- `cmp specs/2026-12-02/25-translate-x-posts-paragraph-by-paragraph.fixture.html utils/testing/x-new-paragraphs.html`: fixture is verbatim.

**Validation results:** `pnpm compile` passed; both focused suites passed (51 tests); `cmp` confirmed byte identity. No production call sites changed; the pipeline runs the full regression suite at merge.
