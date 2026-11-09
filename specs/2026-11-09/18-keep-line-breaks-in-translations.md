Status: ready_for_planning
# Keep line breaks in translations

Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md`

## Problem Statement

A paragraph made of several lines (a headline, a blank line, then a quote on X, or lines split by `<br>` anywhere) comes back as one dense block. The source text sent for translation has its line breaks collapsed into spaces, and the inserted translation renders any newline it has as a space. In bilingual mode the translation is also glued directly under its original, so it is hard to tell where the original ends and the translation begins.

## Solution

A paragraph's source text keeps the line breaks the page actually displays: every `<br>`, and every newline in a text node whose computed `white-space` preserves newlines (`pre`, `pre-wrap`, `pre-line`, `break-spaces`). Newlines the page collapses into spaces (ordinary HTML source formatting) still become spaces. The prompt tells the model to keep the source's line breaks. The inserted translation displays the line breaks it was returned with, as one block after the whole original. In bilingual mode, the translation of a `p`, `div`, `blockquote`, or `figcaption` paragraph starts one blank line (about one line height) below its original; other paragraph tags and translation-only mode keep their current spacing.

## User Stories

1. As a reader, I want a translated multi-line X post to keep its line breaks and blank lines, so that it reads like the original.
2. As a reader, I want a paragraph with `<br>` line breaks translated with those breaks in place, so that addresses, poems, and lists inside one paragraph keep their shape.
3. As a reader, I want newlines from ordinary HTML source formatting to stay spaces, so that normal paragraphs are not split into odd lines.
4. As a reader, I want the translation to show the line breaks the model returned even when their count differs from the original, so that I still get a translation instead of an error.
5. As a reader, I want no retry or error when the line count differs, so that it costs no extra requests.
6. As a reader, I want the translation to stay one block after the whole original, so that original and translation are easy to tell apart.
7. As a reader in bilingual mode, I want a blank line between a body paragraph and its translation, so that I can see where the original ends.
8. As a reader, I want list items, table cells, definition terms and descriptions, and headings to keep their current tight spacing, so that lists and tables do not spread out.
9. As a reader in translation-only mode, I want no added blank line, so that the translated page reads as one text.
10. As a reader, I want the blank line and line breaks with every translation path (toggle, `always`, content added later, hover, Retry), so that it behaves the same everywhere.
11. As a reader, I want a translation returned unchanged apart from line-break differences still treated as unchanged, so that the hide-identical rule keeps working.
12. As a reader, I want restore to leave the page byte-for-byte as before, so that the layout rules leave no trace.
13. As a maintainer, I want `docs/behavior.md` to describe the line-break and blank-line rules, so that later work keeps them.

## Implementation Decisions

- **Paragraph collector (own text)**: a `br` element inside the paragraph's own text contributes a newline. A text node's newlines are kept only when the computed `white-space` of its parent element preserves newlines (`pre`, `pre-wrap`, `pre-line`, `break-spaces`); otherwise they count as ordinary whitespace. Normalisation then: within each line, collapse every run of non-newline whitespace to one space and trim the line; keep every newline (so a blank line stays a blank line, and the number of line breaks between two lines is kept); trim leading and trailing empty lines. A paragraph with no displayed line breaks yields exactly today's text. `white-space` is read as `getComputedStyle(parent).whiteSpace` of the text node's parent element (jsdom resolves the inherited value correctly), and only for text nodes whose `nodeValue` contains `\n`, so text without newlines costs no style lookup. The `Paragraph.text` contract changes from "whitespace collapsed" to "whitespace collapsed within lines, displayed line breaks kept as `\n`".
- **Hover** uses the same collector, so hover text carries the same line breaks.
- **Prompt**: one added system-prompt line instructing the model to keep each paragraph's line breaks (`\n`) and blank lines in the same places in its translation. No check of the returned line count; a reply that is otherwise valid is used as returned.
- **Cache**: unchanged code. The source text now differs for paragraphs with line breaks, so they miss the cache once; no migration (Brief Out of scope).
- **Identical check**: the "returned unchanged" comparison collapses every whitespace run, newlines included, to one space on both the translation and the paragraph's own text before comparing, so it behaves exactly as before for line-break differences.
- **Insertion**: the translation span stays one `display: block` span appended as the paragraph's last child, holding the returned text as its text content; the injected stylesheet gives `[data-bilingual-web-translation]` `white-space: pre-line !important`, so returned newlines show as line breaks and blank lines while other whitespace still collapses. No `br` elements are inserted, no interleaving.
- **Blank line**: the injected stylesheet adds `margin-top: 1lh !important` (one line height of the translation's own font) to `[data-bilingual-web-translation]` only when the root's mode is `bilingual` and the translation's parent paragraph is `p`, `div`, `blockquote`, or `figcaption` (direct-child selectors such as `html[data-bilingual-web-mode="bilingual"] :is(p, div, blockquote, figcaption) > [data-bilingual-web-translation]`). `li`, `td`, `th`, `dt`, `dd`, and `h1`–`h6` get no margin; translation-only mode gets none. Spinners and inline errors keep their spacing. A mode change applies live through the existing root attribute.
- **Docs**: `docs/behavior.md` Paragraphs (own text keeps displayed line breaks; what counts as one), Prompt (keep line breaks; no line-count enforcement), Insertion and restore (translation shows returned line breaks; the identical comparison ignores line-break differences), Display modes (the blank line in bilingual mode for the four tags), Translation styles (the None style's "no visual change beyond their own line" also allows the bilingual blank line), and Translation cache (paragraphs with line breaks miss the old cache once).

## Testing Decisions

- Good tests assert external behaviour: the source text handed to `translate`, the prompt messages, and the DOM and computed style of inserted translations. They do not assert internal helpers.
- Paragraph collector tests (prior art: the existing collector tests): `<br>` becomes `\n`; a `white-space: pre-wrap` element's text keeps `\n` and `\n\n`; ordinary markup with source newlines yields a single line; spaces around newlines are trimmed per line; leading and trailing blank lines are trimmed; nested blocks and excluded content still contribute a space.
- Page translator tests (prior art: the jsdom page translator tests with the fake `IntersectionObserver` and a `translate` stub): the request carries the line breaks; the inserted translation's text keeps the returned newlines and its computed `white-space` is `pre-line`; a returned translation with a different line count is inserted as returned with no second request; a translation equal to the source apart from line breaks inserts nothing.
- Blank line: in bilingual mode a `p`, `div`, `blockquote`, and `figcaption` translation has computed `margin-top` set by the stylesheet; `li`, `td`, `h2` translations do not; in translation-only mode none do; a mode change switches it live. jsdom resolves `1lh` (for example `18.4px` under a `p`, `0px` under an `li`), so assert computed `margin-top` directly.
- Hover: a hovered `pre-wrap` paragraph sends its line breaks.
- Prompt tests (prior art: the prompt assertions in the Translation service tests, `utils/translation-service.test.ts`): the system prompt includes the keep-line-breaks instruction.
- Restore: after translating paragraphs with line breaks, restore leaves `body.innerHTML` unchanged.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge: on x.com, a multi-paragraph post translates with its paragraph breaks and a blank line before the translation (Brief Acceptance 14, first part).

## Out of Scope

- Interleaving lines, or splitting one paragraph into several translations (Brief Out of scope).
- Enforcing a matching line count (Brief Out of scope).
- Settings for spacing or layout; clearing or migrating the cache (Brief Out of scope).
- The "Show more" exclusion and re-translating expanded X posts: `specs/2026-11-09/19-translate-expanded-x-posts.md`.
