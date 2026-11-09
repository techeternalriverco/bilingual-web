Status: completed
# 03: Emoji images appear in translations as the same images

**What to build:** An inline image in a paragraph's own text whose `alt` is an emoji (as X draws emoji) appears in the translation as a copy of that image, at the place the reply puts its marker. Other images (icons, avatars, descriptive `alt`) are not carried into translations. An emoji inside a link stays inside the translated link. A paragraph whose only own content is an emoji image is still not collected.

Follow the Spec's Implementation Decisions exactly:

- **Emoji item**: an `img` in own text whose `alt`, trimmed, matches `/^(?:\p{RGI_Emoji}|\p{Extended_Pictographic})+$/v` (a bare `❤` counts; digits, `#`, words do not). Other images contribute nothing, as today.
- **Marked text**: the n-th emoji becomes `<eN/>`, numbered separately from links from 1 in document order; an emoji inside a link is marked inside that link's markers. `plainText` uses the emoji's `alt`. The paragraph test removes markers and emoji, so an emoji-only element is not collected.
- **Building**: an intact `<eN/>` with a known, unused emoji id becomes a shallow clone of the original `img` without its `id` (same `src` and `alt`); inner emoji markers of a non-verbatim link become emoji inside the new link. Repeated, unknown, or malformed emoji markers follow Ticket 02's imperfect-reply rule.
- **Docs**: `docs/behavior.md` Paragraphs (emoji items and `<eN/>` markers), Insertion and restore (emoji images copied), Translation cache (paragraphs with emoji miss the old cache once).

**Source:** `specs/2026-11-09/20-keep-links-and-emoji-in-translations.md` (User Stories 8, 9; Implementation Decisions: Inline items — emoji, Marked source text, Building the translation — emoji; Testing Decisions: Collector emoji cases, Emoji, Emoji-only paragraph). Brief: `briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md` (Acceptance 5, 11 emoji part).

**Blocked by:** 02 (extends the same marker parser and builder; order avoids conflicting edits).

- [x] `<img alt="😀">` and a bare `<img alt="❤">` become `<eN/>` markers in the sent text; `<img alt="Avatar">` and `<img alt="1">` add nothing.
- [x] An emoji inside a link is marked inside the link markers (`<a1>hi <e1/></a1>`).
- [x] The translation contains a copy of the emoji image with the same `src` and `alt`, without `id`, at the marker's place; a non-emoji image is not copied.
- [x] A repeated or unknown `<eN/>` is dropped with no error and no retry.
- [x] An element whose only own content is an emoji image is not collected and sends nothing.
- [x] `docs/behavior.md` describes emoji image preservation in Paragraphs, Insertion and restore, and Translation cache.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/paragraph-collector.test.ts utils/page-translator.test.ts` — emoji collector and insertion tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n -i "emoji" docs/behavior.md` — the emoji rules are present.

## Validation results

- Spec-agreed seams: collector output and page translator requests/DOM. Red observed for emoji source collection and nested emoji insertion before implementation.
- `pnpm compile`: passed.
- Collector/page tests: 270 passed.
- `pnpm test`: 587 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Documentation grep and `git diff --check`: passed. Independent review follows implementation.

## Review round 1 validation

- Unsafe link content now retains intact emoji markers. The paragraph eligibility variable is explicitly boolean; collector behavior remains unchanged.
- `pnpm compile`: passed.
- All Ticket-specific test files run together (collector, page translator, translation service, page display): 338 passed across 4 files.
- `pnpm test`: 605 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- All four documentation grep commands and `git diff --check`: passed.
- Retained marker-grammar and item-lookup/id-allocation duplication recorded as backlog `2026-11-09-s-20-keep-links-and-emoji-02` and `2026-11-09-s-20-keep-links-and-emoji-03`.
