Status: ready_for_planning
# Keep links and emoji in translations

Brief: `briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md`

## Problem Statement

Translations are inserted as plain text, so every link in the original disappears from its translation: @mentions, #hashtags, and URLs on X, and ordinary links in articles. The model also rewrites or drops link text it should keep ("the AMD 495 that @AnushElangovan gave me" came back as "AMD 給我的那台"). X draws emoji as images, and those are missing from translations too. A reader who relies on the translation loses who is talked about, where the post points, and its emoji.

## Solution

The source text sent for translation marks each link and emoji image in the paragraph's own text with numbered markers, and the prompt tells the model to keep them. The translation is built from the reply: each intact link marker becomes a link that copies the original's `href`, `target`, `rel`, and `class`; each intact emoji marker becomes a copy of the original emoji image. Link text that is an @mention, #hashtag, $cashtag, or URL is always shown exactly as in the original; other link text is the model's translation. Markers the reply loses, repeats, or garbles degrade to plain text or nothing, and the translation is always shown, with no retry and no error. This applies on every site and every translation path.

## User Stories

1. As a reader on X, I want @mentions in a translated post shown as links, so that I still know who is talked about and can open their profile.
2. As a reader on X, I want #hashtags and $cashtags in the translation as links with their exact original text, so that I can follow them.
3. As a reader, I want URLs in a translation kept verbatim and linked, so that I can open them from the translation.
4. As a reader, I want mention, hashtag, cashtag, and URL text never rewritten by the model, so that names and handles stay exact.
5. As a reader of an article, I want an ordinary link such as "read the full report" translated and still linked, so that the translation reads naturally and still points to the same page.
6. As a reader, I want a translated link to look like the original link, so that I recognise it as a link.
7. As a reader, I want a paragraph with several links to keep each link on the text the translation places it on, each with its own destination, so that word order changes do not mix up links.
8. As a reader on X, I want emoji drawn as images to appear in the translation as the same images, so that the post keeps its tone.
9. As a reader, I want ordinary images (icons, avatars, images with descriptive `alt`) left out of translations, so that translations do not duplicate pictures.
10. As a reader, I want a translation shown even when the model mangles markers, so that I never lose a translation over a missing link.
11. As a reader, I want links the model mangled shown as plain text, so that no marker syntax leaks into the page.
12. As a reader, I want this on every path (toggle, `always`, content added later, hover, Retry, and X re-translation of expanded posts), so that behaviour is the same everywhere.
13. As a reader in translation-only mode, I want links and emoji in the translation visible and clickable while the original is hidden, so that translation-only mode loses nothing.
14. As a reader, I want a paragraph returned unchanged (with links or emoji) still to insert nothing, so that names are not printed twice.
15. As a reader, I want restore to remove translated links and emoji with everything else, leaving the page byte-for-byte as before, so that restore stays exact.
16. As a reader, I want links with script URLs never copied as live links, so that a translation cannot run code by a click.
17. As a maintainer, I want `docs/behavior.md` to describe link and emoji preservation and the imperfect-reply rule, so that later work keeps them.

## Implementation Decisions

- **Inline items (paragraph collector).** While building a paragraph's own text, the collector records its inline items in document order:
  - a **link** is an `a[href]` in own text with non-empty own text after normalisation;
  - an **emoji** is an `img` in own text whose `alt`, trimmed, is one or more emoji and nothing else (`/^(?:\p{RGI_Emoji}|\p{Extended_Pictographic})+$/v`, so a bare `❤` without VS16 counts while digits, `#`, and words do not).
  Other images contribute nothing, as today. A link nested in excluded content or a skipped region is not an item, by the existing rules.
- **Marked source text.** `Paragraph.text`, the text sent for translation, wraps the n-th link's text as `<aN>…</aN>` and replaces the n-th emoji with `<eN/>`, numbering links and emoji separately from 1 in document order. An emoji inside a link is marked inside that link's markers. The line-break normalisation from the previous Spec applies to the text between markers. A paragraph with no items has exactly today's text. `Paragraph` additionally carries:
  - `items`: for each marker id, the original element (the `a` or `img`) and, for links, whether its text is **verbatim**;
  - `plainText`: the own text without markers (emoji contribute their `alt`), used only for the target-language check.
  Whether an element is a paragraph is still decided by its own text with markers and emoji removed being non-empty, so an emoji-only paragraph is not collected, exactly as today.
- **Verbatim link text.** A link's text, trimmed, is verbatim when it is a mention, hashtag, or cashtag (`@`, `#`, `＃`, or `$` followed by letters, digits, or `_` and nothing else), or a URL (no whitespace and either starting with `http://`, `https://`, or `www.`, or of the form `domain.tld[/…]`, including X's truncated display such as `github.com/foo…`), or equal to its `href` attribute or its resolved `href`.
- **Session state.** The session keeps, per paragraph, the items of the text it sent, so insertion uses the items that match the request even if the page changed meanwhile. The page run stores the whole `Paragraph` (not just its text) for each registered element and passes it to `request`; the X change detection passes the whole `Paragraph` returned by recomputing it. Both still compare the marked `text` only.
- **Prompt.** Added system-prompt lines: the text may contain `<aN>…</aN>` link markers and `<eN/>` emoji markers; keep every marker exactly once, put each link marker around the translated words it belongs to, keep each emoji marker at the matching place, and leave text inside a link marker unchanged when it is an @mention, #hashtag, $cashtag, or URL. The JSON reply contract is unchanged.
- **Building the translation.** The translation span is built from the reply with DOM APIs only, never `innerHTML`: text runs become text nodes (keeping the previous Spec's `white-space: pre-line` rendering).
  - An intact link pair `<aN>…</aN>` whose `N` is a known link id and not yet used becomes a new `a` element with only `href`, `target`, `rel`, and `class` copied from the original when present. Its content, when verbatim, is a deep clone of the original link's child nodes with every `id` attribute removed (so hidden parts of X's URL display stay hidden and the text is exact); otherwise it is the reply's inner text (inner emoji markers still become emoji).
  - An intact `<eN/>` whose `N` is a known emoji id and not yet used becomes a shallow clone of the original `img` without its `id` attribute (same `src` and `alt`).
  - Imperfect replies: a repeated marker after its first use, an unknown id, an unpaired opening or closing link marker, or a malformed marker yields its inner text as plain text and drops the marker syntax itself; a missing marker simply does not appear. An opening marker with no closing one ends at the end of the text. Nothing is retried and no error is shown.
  - A paragraph sent with no items gets its reply inserted as plain text, with no marker parsing, exactly as today (so literal `<a1>`-like text in such a paragraph survives).
  - Link safety: an `href` whose resolved URL protocol is not `http:`, `https:`, or `mailto:` is not copied; that link's content is inserted as plain text.
- **Returned unchanged.** The comparison removes every marker (`<aN>`, `</aN>`, `<eN/>`) from both the reply and the sent marked text, collapses whitespace on both as today, and compares. Equal still inserts nothing.
- **Batches.** The 2,000-character batch limit counts the sent marked text (code unchanged), so markers count toward it.
- **Cache.** Code unchanged; the marked source differs, so paragraphs with links or emoji miss the old cache once (Brief Scope). No migration.
- **Display.** No stylesheet change is needed: the translation span stays visible in translation-only mode, so its children are visible and clickable. Inserted links and images live inside the translation span, so they are never collected and restore removes them with it.
- **Docs.** `docs/behavior.md` Paragraphs (inline items and markers), Prompt (marker instructions), Insertion and restore (links, verbatim text, emoji, imperfect replies, link safety, returned-unchanged with markers), Display modes (links clickable in translation-only mode), Batches and concurrency (the limit counts marked source text), and Translation cache (paragraphs with links or emoji miss the old cache once).

## Testing Decisions

- Good tests assert external behaviour: the text handed to `translate`, the prompt, and the inserted DOM. Prior art: the paragraph collector tests, the jsdom page translator tests with the fake `IntersectionObserver` and a `translate` stub, and the prompt assertions in `utils/translation-service.test.ts`.
- Collector: links and emoji become numbered markers in document order; a non-emoji image adds nothing; a link inside excluded content is not marked; an emoji inside a link nests; `plainText` has no markers; a paragraph without items has unchanged text.
- Links: an `@AnushElangovan` link round-trips with the same `href`, `target`, `rel`, `class` and exact text even when the reply rewrites the inner text; a #hashtag, $cashtag, and URL stay verbatim; an ordinary link keeps its `href` with the reply's translated text; several links follow the reply's order, each with its own `href`.
- Emoji: an `<img alt="😀">` becomes a copy with the same `src` and `alt` at the marker's place; `<img alt="Avatar">` is not copied.
- Imperfect replies: dropped, repeated, unknown, unpaired, and malformed markers insert a translation with no error and no second request, no literal marker text, and intact markers still restored.
- Safety: a `javascript:` link is inserted as plain text; reply text containing HTML such as `<b>x</b>` is inserted as text, not markup.
- Paths: links and emoji preserved via toggle, `always`, content added later, hover, Retry, and X re-translation after expansion.
- Translation-only mode: the translation's link and copied emoji image are visible (computed `display` not `none`) while the original is hidden, and clicking the link is not prevented by the extension.
- Existing assertions that change: texts sent for paragraphs containing `a[href]` become marked, so update `utils/paragraph-collector.test.ts` ("Intro with a link, …") and the `utils/page-translator.test.ts` X-post and nested-link cases (for example `'Main post link #topic'` becomes `'Main post <a1>link</a1> #topic'`, and the `'Nested link.'` case) to the marked form.
- Emoji-only paragraph: an element whose only own content is an emoji image is not collected and sends nothing.
- No items: a paragraph without links or emoji whose reply contains `<a1>x</a1>` shows that text literally.
- Verbatim URL: a link whose children include a visually hidden span keeps those children (cloned without ids).
- Returned unchanged: a reply equal to the source with its markers inserts nothing.
- Restore: after translating paragraphs with links and emoji, `body.innerHTML` is byte-for-byte as before.
- Prompt: the system prompt includes the marker instructions.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge: on x.com, the DHH post mentioning `@AnushElangovan` shows `@AnushElangovan` as a blue link in the translation that opens the profile, a post with emoji (including a bare ❤) shows the same emoji in its translation, and a post with a URL link shows it in the translation looking like the original (Brief Acceptance 12).

## Out of Scope

- Bold, italic, inline code, and other inline formatting (Brief Out of scope).
- In-app navigation, X hover cards, or forwarding clicks to the original link; a full page load on click is acceptable (Brief Out of scope).
- Images other than emoji (Brief Out of scope).
- Retrying when markers are lost (Brief Out of scope).
- Clearing or migrating cache entries; new settings (Brief Out of scope).
