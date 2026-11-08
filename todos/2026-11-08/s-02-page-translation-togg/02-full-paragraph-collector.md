Status: completed
# 02: Translate every paragraph block and leave code, forms, and opt-outs alone

**What to build:** Toggling now translates the whole page, not just `p`. The Paragraph collector walks `document.body` and returns every element from the fixed block tag list `p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, td, th, figcaption, div` whose own text (text nodes and inline descendants, excluding nested block-tag children) is non-empty after trimming. It never collects anything inside `code`, `pre`, `script`, `style`, `.notranslate`, `[translate="no"]`, `input`, `textarea`, `select`, `[contenteditable]` (any value except `false`), or the extension's own inserted nodes. A nested paragraph's outer element is translated for its own text only. The tag list is fixed (not computed `display`) so jsdom tests stay deterministic. No main-content detection.

**Source:** `specs/2026-11-08/02-page-translation-toggle.md` (User Stories 4, 8, 16; Implementation Decisions: Paragraph collector, Translation controller (nested paragraph), `docs/behavior.md`; Testing Decisions: Paragraph collector). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 7).

**Blocked by:** 01 (Alt+A translates the page's paragraphs and restores the original).

- [x] Fixture pages: each tag in the block list is collected when it has own text; an element with only whitespace own text is not.
- [x] Fixture pages: text inside each excluded context (`code`, `pre`, `script`, `style`, `.notranslate`, `[translate="no"]`, `input`, `textarea`, `select`, `[contenteditable]`, `[contenteditable="true"]`, `[contenteditable=""]`) is never collected and never sent; `[contenteditable="false"]` content is collected.
- [x] Nested blocks: a `div` containing text plus a child `p` yields two paragraphs; the `div`'s source text excludes the `p`'s text, and inline descendants (`a`, `em`, `span`) count as own text.
- [x] The extension's own inserted translation elements are never collected, so toggling, restoring, and toggling again does not translate translations.
- [x] Restore stays byte-for-byte on a fixture with nested blocks, `li`, `td`, and headings.
- [x] `docs/behavior.md` records the paragraph definition (tag list, own-text rule) and the exclusion list.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — collector fixture tests (each tag, each exclusion, `contenteditable="false"`, nested own text, own-node exclusion) and nested-fixture restore test pass, plus all existing tests.
- `grep -q 'translate="no"' docs/behavior.md && grep -q 'figcaption' docs/behavior.md` — behavior doc records the paragraph definition and exclusions.

## Validation results (2026-11-08)

- `pnpm compile` — pass.
- `pnpm test` — pass: 9 files, 90 tests (each block tag, whitespace-only, each exclusion including `contenteditable` variants and `"false"`, self-matching exclusions, inline `code` left out, nested own text, own-node exclusion, nested-fixture restore byte-for-byte, no re-translation across toggles).
- `grep` behavior doc checks — pass.
- Note: excluded inline text (e.g. inline `code`) is dropped from the surrounding paragraph's source text, as the Ticket requires ("never collected and never sent").
