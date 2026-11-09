Status: completed
# 01: Translations keep the original's displayed line breaks

**What to build:** A paragraph whose page shows line breaks (every `<br>`, and every newline inside text whose computed `white-space` preserves newlines, such as an X post) is sent for translation with those breaks as `\n`, including blank lines. The prompt asks the model to keep them, and the inserted translation shows the line breaks it was returned with, as one block after the whole original. Newlines the page collapses into spaces (ordinary HTML source formatting) still become spaces, so a paragraph with no displayed line breaks sends exactly today's text. This works on every translation path (toggle, `always`, content added later, hover, Retry), and restore still leaves the page unchanged.

Follow the Spec's Implementation Decisions exactly:

- **Paragraph collector (own text)**: a `br` in the paragraph's own text contributes `\n`. A text node's newlines are kept only when `getComputedStyle(parent).whiteSpace` of its parent element is `pre`, `pre-wrap`, `pre-line`, or `break-spaces`, and the style is read only for text nodes whose `nodeValue` contains `\n`. Normalisation: within each line collapse runs of non-newline whitespace to one space and trim the line; keep every newline (blank lines and the count of breaks between lines survive); trim leading and trailing empty lines. Nested blocks and excluded content still contribute a space. Update the `Paragraph.text` doc comment to "whitespace collapsed within lines, displayed line breaks kept as `\n`".
- **Hover** uses the same collector, so hover text carries the same line breaks.
- **Prompt**: one added system-prompt line telling the model to keep each paragraph's line breaks (`\n`) and blank lines in the same places. No line-count check; an otherwise valid reply is used as returned, with no retry and no error.
- **Cache**: no code change (paragraphs with line breaks miss the old cache once).
- **Identical check**: the "returned unchanged" comparison collapses every whitespace run, newlines included, to one space on both the translation and the paragraph's own text before comparing.
- **Insertion**: the translation stays one `display: block` span appended as the paragraph's last child, holding the returned text as text content; the injected stylesheet gives `[data-bilingual-web-translation]` `white-space: pre-line !important`. No `br` elements inserted, no interleaving.
- **Docs**: `docs/behavior.md` Paragraphs (own text keeps displayed line breaks; what counts as one), Prompt (keep line breaks; no line-count enforcement), Insertion and restore (translation shows returned line breaks; the identical comparison ignores line-break differences), and Translation cache (paragraphs with line breaks miss the old cache once).

**Source:** `specs/2026-11-09/18-keep-line-breaks-in-translations.md` (User Stories 1–6, 10–13; Implementation Decisions: Paragraph collector, Hover, Prompt, Cache, Identical check, Insertion, Docs for Paragraphs/Prompt/Insertion and restore/Translation cache; Testing Decisions: Paragraph collector, Page translator, Hover, Prompt, Restore). Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md` (Acceptance 1–4, 12, 13 line-break part).

**Blocked by:** None (can start immediately).

- [x] `<br>` in a paragraph's own text becomes `\n` in the text sent to `translate`.
- [x] Text in a `white-space: pre-wrap` element keeps its `\n` and `\n\n`; spaces around newlines are trimmed per line; leading and trailing blank lines are trimmed.
- [x] Ordinary markup whose source contains newlines yields a single line, identical to today's text; nested blocks and excluded content still contribute a space.
- [x] The system prompt includes the keep-line-breaks instruction.
- [x] The inserted translation's text keeps the returned newlines and its computed `white-space` is `pre-line`; a returned translation with a different line count is inserted as returned with no second request.
- [x] A translation equal to the source apart from line-break or whitespace differences inserts nothing.
- [x] A hovered `pre-wrap` paragraph sends its line breaks.
- [x] After translating paragraphs with line breaks, restore leaves `body.innerHTML` unchanged.
- [x] `docs/behavior.md` describes the line-break rules in Paragraphs, Prompt, Insertion and restore, and Translation cache.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/paragraph-collector.test.ts utils/page-translator.test.ts utils/translation-service.test.ts utils/page-display.test.ts` — collector, insertion, identical check, hover, prompt, and restore tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n -i "line break" docs/behavior.md` — the Paragraphs, Prompt, Insertion and restore, and Translation cache rules are present.

## Validation results

- TDD at the Spec-approved collector, translation request/DOM, hover, and service prompt seams: observed red for `<br>`, preserved text newlines, the prompt instruction, rendered `pre-line`, and the unchanged comparison; each passed after its minimal implementation.
- `pnpm compile` — passed.
- Targeted four-file test command — passed, 241 tests.
- `pnpm test` — passed, 508 tests across 22 files.
- `pnpm check:zip` — passed; valid Manifest V3 zip.
- Documentation grep — passed; all four sections describe line-break behavior.
- Review is delegated to the pipeline Review Agent after both Tickets are committed.
