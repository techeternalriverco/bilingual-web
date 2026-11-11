Status: completed
# 01: X post text is one paragraph, with mentions and URLs as link markers in place

**What to build:** On x.com and twitter.com, a post's text (`[data-testid="tweetText"]`) is translated as one paragraph on every path: page toggle, hover, X change detection ("Show more" re-translation), and posts X fills in later. Every element X places inside the post text, including the inline `div` around each @mention, is inline content of that paragraph and never a paragraph of its own, so the mention reaches the model as a link marker in its place in the sentence and comes back as a link when the reply keeps the marker. Other sites keep today's paragraph collection exactly. Translation-only display is Ticket 02; lost-marker recovery is Ticket 03.

Follow the Spec's Implementation Decisions exactly:

- **Site content rules**: the X entry gains `unitSelector: '[data-testid="tweetText"]'`, returned by the site content lookup. Other sites have no unit.
- **Collector, X unit**: the paragraph collector accepts an optional unit selector. With a unit, candidates are the elements matching the unit (the root itself when it matches); an added node inside an existing unit also yields that enclosing unit (`closest`), and registering the same unit twice stays a no-op. Inside a unit, block-tag descendants are walked as inline content (text, links, emoji, line breaks) and are never paragraphs of their own. Exclusions (inline `code`, `.notranslate`, the Show more link, the extension's own nodes) still apply inside the unit. Elements outside any unit on X are not collected by page translation. Without a unit, nothing changes.
- **Hover and change detection**: `paragraphAt` with a unit returns the nearest enclosing unit when the target is inside one, so hover over a mention translates the whole post and X change detection recomputes the whole post. A target outside any unit on X keeps today's block-tag hover behaviour.
- **Cache**: no code change; X posts with mentions miss the old cache once.
- **Docs**: `docs/behavior.md` Site content (X post text is one paragraph; inline wrappers are part of it; hover targets the whole post; rewrite "Paragraph tags, own-text rules … stay unchanged" with the X unit exception), Paragraphs (the X unit exception to the block-tag list), Hover translation (on X the paragraph is the enclosing post text), Translation cache (X posts with mentions miss the old cache once).

**Source:** `specs/2026-11-11/21-keep-mentions-and-urls-in-x-translations.md` (User Stories 1–4, 11, 12, 14, 15, 16; Implementation Decisions: Site content rules, Collector X unit, Hover and change detection, Returned unchanged, Cache, Docs; Testing Decisions: fixtures, `@AnushElangovan` post, `@ASUS` post, Markers kept, Hover, X expansion, Restore, Non-X, Existing tests rewritten, Late-filled post). Brief: `briefs/2026-11-11/13-keep-mentions-and-urls-in-x-translations.md` (Acceptance 1, 2, 3, 8, 9, 10 X paragraph part).

**Blocked by:** None (can start immediately).

- [x] Tests use the two live post snippets from the Brief's Why section verbatim as fixtures (class lists may stay trimmed), wrapped in an `article` where needed, on an `x.com` hostname.
- [x] `@AnushElangovan` post: the page toggle sends exactly one paragraph whose text contains `<aN>@AnushElangovan</aN>` between "AMD 495 that" and "gave me"; no request contains a separate mention paragraph.
- [x] `@ASUS` post: one paragraph whose text contains link markers for `@ASUS` and the URL (`https://arewearmyet.com`) in place.
- [x] When the reply keeps the markers, the translation contains `@AnushElangovan`, `@ASUS`, and the URL as links with the original `href`, `target`, `rel`, `class` and exact text (the URL keeps its `aria-hidden` `https://` span).
- [x] Hover: holding the modifier over the mention sends the whole post once.
- [x] X expansion: after "Show more" changes the post text to include another mention, the re-translation sends the whole post with every mention and URL as markers and shows them as links.
- [x] Late-filled post: children added into an existing empty post-text element while translated register the post once and send it.
- [x] Restore after each case leaves `body.innerHTML` byte-for-byte; an unchanged reply inserts nothing.
- [x] Non-X: a `p` containing a nested `div` is still collected as two paragraphs, as today.
- [x] `utils/site-content.test.ts` expects `unitSelector` on X hosts and none elsewhere.
- [x] `utils/page-translator.test.ts` "collects nested post paragraphs with unchanged own-text and exclusion rules" is renamed and rewritten to the unit rule (the nested `p` becomes part of the post's text in document order, e.g. `'Outer inline Nested <a1>post</a1>. Inline landmark text.'`).
- [x] `docs/behavior.md` Site content, Paragraphs, Hover translation, and Translation cache describe the X unit rule.

**Validation results:**
- TDD: the live mention fixture failed with two translations before the unit implementation, then passed with one complete post; late-filled text nodes failed before mutation collection was extended, then passed.
- `pnpm compile`: passed.
- Targeted tests: 304 passed across 3 files.
- `pnpm test`: 613 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip built (100.58 kB).
- Documentation grep: matched lines 152, 162, 165, and 261.
- Validation performed by a read-only validator; manual live-browser checks remain for the Firstmate after merge, as specified.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/site-content.test.ts utils/paragraph-collector.test.ts utils/page-translator.test.ts` — unit lookup, collection, toggle, hover, expansion, late-fill, restore, and non-X tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n "tweetText\|one paragraph" docs/behavior.md` — the X paragraph rule is present.
