Status: completed
# 01: Translations keep the original's links, with verbatim mention, hashtag, cashtag, and URL text

**What to build:** When a page is translated with the toggle, every `a[href]` in a paragraph's own text shows up in the translation as a link at the place the model's reply puts it, copying the original's `href`, `target`, `rel`, and `class`. Link text that is an @mention, #hashtag, $cashtag, or URL reads exactly as the original (even if the model rewrote it); other link text, such as "read the full report", is the model's translation. A paragraph without links sends exactly today's text and inserts its reply as plain text, as today. This Ticket covers well-formed replies on the toggle path; imperfect replies and link safety are Ticket 02, emoji Ticket 03, the other paths Ticket 04.

Follow the Spec's Implementation Decisions exactly:

- **Inline items (links only here)**: the collector records, in document order, each `a[href]` in own text with non-empty own text after normalisation. A link inside excluded content or a skipped region is not an item.
- **Marked source text**: `Paragraph.text` wraps the n-th link's text as `<aN>…</aN>` (numbered from 1). Line-break normalisation applies to text between markers. `Paragraph` also carries `items` (per marker id: the original element and, for links, whether its text is verbatim) and `plainText` (own text without markers), used only for the target-language check. Whether an element is a paragraph is still decided by its own text with markers removed being non-empty.
- **Verbatim link text**: trimmed text that is a mention/hashtag/cashtag (`@`, `#`, `＃`, or `$` followed by letters, digits, or `_` only), or a URL (no whitespace and starting with `http://`, `https://`, `www.`, or of the form `domain.tld[/…]`, including X's truncated `github.com/foo…`), or equal to its `href` attribute or resolved `href`.
- **Session state**: the session keeps per paragraph the items of the text it sent, and insertion uses those. The page run stores the whole `Paragraph` per registered element and passes it to `request`; comparisons still use the marked `text`.
- **Prompt**: the system-prompt marker lines from the Spec (keep every marker exactly once, link markers around the translated words they belong to, emoji markers at the matching place, text inside a link marker unchanged when it is an @mention, #hashtag, $cashtag, or URL). JSON reply contract unchanged.
- **Building the translation**: DOM APIs only, never `innerHTML`; text runs become text nodes (`white-space: pre-line` rendering kept). An intact `<aN>…</aN>` with a known, unused link id becomes a new `a` with only `href`, `target`, `rel`, `class` copied when present; its content is a deep clone of the original link's child nodes with every `id` removed when verbatim, else the reply's inner text. A paragraph sent with no items gets its reply as plain text with no marker parsing.
- **Returned unchanged**: remove every marker from both the reply and the sent marked text, collapse whitespace as today, compare; equal inserts nothing.
- **Batches and cache**: no code change; the limit counts the marked text.
- **Existing assertions**: update the `utils/paragraph-collector.test.ts` "Intro with a link, …" case and the `utils/page-translator.test.ts` X-post and nested-link cases (for example `'Main post link #topic'` becomes `'Main post <a1>link</a1> #topic'`, and the `'Nested link.'` case) to the marked form.
- **Docs**: `docs/behavior.md` Paragraphs (inline link items and markers), Prompt (marker instructions), Insertion and restore (links, verbatim text, returned-unchanged with markers), Batches and concurrency (the limit counts marked source text), Translation cache (paragraphs with links miss the old cache once).

**Source:** `specs/2026-11-09/20-keep-links-and-emoji-in-translations.md` (User Stories 1–7, 14, 17; Implementation Decisions: Inline items, Marked source text, Verbatim link text, Session state, Prompt, Building the translation, Returned unchanged, Batches, Cache, Docs; Testing Decisions: Collector, Links, Existing assertions, No items, Verbatim URL, Returned unchanged, Prompt). Brief: `briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md` (Acceptance 1–4, 9, 11 links part).

**Blocked by:** None (can start immediately).

- [x] Links become `<aN>…</aN>` markers in document order in the text sent to `translate`; a link inside excluded content is not marked; `plainText` has no markers; a paragraph without links has unchanged text.
- [x] An `@AnushElangovan` link round-trips with the same `href`, `target`, `rel`, `class` and text exactly `@AnushElangovan`, even when the reply rewrites the text inside the marker.
- [x] A #hashtag, $cashtag, and URL link keep their original text verbatim, with their link; a verbatim URL link whose children include a visually hidden span keeps those children, cloned without `id`s.
- [x] An ordinary link (`<a href="/report">read the full report</a>`) keeps its `href` with the reply's translated text.
- [x] Several links follow the reply's order, each with its own `href`.
- [x] A paragraph without items whose reply contains `<a1>x</a1>` shows that text literally.
- [x] A reply equal to the source apart from markers and whitespace inserts nothing.
- [x] The system prompt includes the marker instructions.
- [x] Updated existing collector and page-translator assertions use the marked form.
- [x] `docs/behavior.md` describes the link rules in Paragraphs, Prompt, Insertion and restore, Batches and concurrency, and Translation cache.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/paragraph-collector.test.ts utils/page-translator.test.ts utils/translation-service.test.ts` — collector, link insertion, verbatim, unchanged, and prompt tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n "<a1>\|aN\|verbatim" docs/behavior.md` — the link rules are present.

## Validation results

- TDD seams: collector output, the page translator request/inserted DOM, and the Translation service prompt, as agreed in the Spec. Red observed for collection, mention insertion, and prompt instructions before implementation.
- `pnpm compile`: passed.
- Targeted collector/page/service tests: 286 passed.
- `pnpm test`: 570 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Documentation grep and `git diff --check`: passed.
- Independent review is the next pipeline stage; no manual X verification in this Ticket.

## Review round 1 validation

- Truncated domain displays without a path (`example.com…`) now stay verbatim. Observed the added DOM test fail before the classification fix.
- `pnpm compile`: passed.
- All Ticket-specific test files run together (collector, page translator, translation service, page display): 338 passed across 4 files.
- `pnpm test`: 605 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- All four documentation grep commands and `git diff --check`: passed.
- Retained marker-grammar and item-lookup/id-allocation duplication recorded as backlog `2026-11-09-s-20-keep-links-and-emoji-02` and `2026-11-09-s-20-keep-links-and-emoji-03`.
