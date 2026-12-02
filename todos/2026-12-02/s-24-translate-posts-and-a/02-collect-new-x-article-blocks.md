Status: completed
# 02: Collect X Article title and body blocks on the new markup

**What to build:** On X hosts, toggling Translate page on an X Article in the new markup, at its status page (`/<user>/status/<id>`, read view inside an `article`) or its standalone article page (`/<user>/article/<id>`, read view not inside an `article`), translates the title and each body paragraph, heading, list item, and quote, each exactly once, with its translation as the last child of its own block, progressively as blocks reach the viewport. The post text accompanying the article is translated like any post. Code blocks, the cover image, figures, the byline (read time), `hr`, and the body's `style` element are not sent. A title with no article body in its read view (a timeline preview card) is not sent. A block nested inside another block is never its own unit, on every path that uses the unit selector: initial collection, content added later, hover, changed-text re-translation, and display unit marking. `docs/behavior.md` describes the new article units.

Follow the Spec's Implementation Decisions exactly:

- **Site content rule**: the X entry's `selector` and `unitSelector` both gain (a) `[data-article-part="title"]` only when the same read view also holds `[data-article-part="body"]`, and (b) each `p`, `h1`–`h6`, `li`, `blockquote` inside `[data-article-body-html]`, excluding any such element inside another such block. `pre` is not a unit. No part uses a class name. Pick how to express the "same read view" and "not inside another block" conditions (a selector or a shared predicate used by every unit-selector path) and record why in the validation results.
- **Fixture**: copy `specs/2026-12-02/24-translate-new-x.article.fixture.html` verbatim to `utils/testing/x-new-article.html`, with a helper that serves it as the status page (as captured) and as the standalone page (read view without an enclosing `article`).
- **Docs**: `docs/behavior.md` Site content (article title and body blocks by `data-article-*` markup on both URLs), Paragraphs (the X unit list), Dynamic content, changed-text re-translation, and Hover translation (the X units they name), and any sentence naming `twitterArticleReadView` as the only X article unit.

**Source:** `specs/2026-12-02/24-translate-posts-and-articles-on-the-new-x.md` (User Stories 9–15, 20–23; Implementation Decisions: Live markup, What the live markup shows, Site content rule parts 2 and 3, Units, Docs; Testing Decisions: Fixtures, New article, No class dependence, Restore). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate Posts and Articles on the New X.md` (Acceptance 2, 3, 5).

**Blocked by:** 01 (Collect post text on the new X markup): it owns the post-text part of the rule that the accompanying post text uses, and the shared X entry this Ticket extends.

- [x] `utils/site-content.test.ts` expects the article title and body-block parts and still asserts no class-name selector in the X entry.
- [x] Status page: toggling sends the title once, each body `p`, `h2`, `h3`, `li`, `blockquote` once (each table-cell `p` once), the accompanying post text once, and nothing from the cover, figure, byline, `hr`, or `style` element.
- [x] Standalone page: the same collection holds with the read view not inside an `article`.
- [x] Nested case: a `p` inside an `li` and a `p` inside a `blockquote` are sent once, from the outer block, by toggle, by content added later, and by hover over the inner `p` (one translation, on the outer block).
- [x] A `pre` in the body is not sent.
- [x] Each translation is inserted as the last child of its own unit.
- [x] Preview card: a `[data-article-part="title"]` with no article body in its read view is not sent.
- [x] Progressive: only blocks reported intersecting are sent.
- [x] Old markup: every existing X post and X Article test passes unchanged.
- [x] Restore leaves `body.innerHTML` byte-for-byte on both page forms.
- [x] `docs/behavior.md` describes the new article title and body-block units on both URLs.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/site-content.test.ts utils/page-translator.test.ts utils/paragraph-collector.test.ts`: rule, both page forms, nested (toggle, added later, hover), `pre`, insertion, preview-card, progressive, old-markup, and restore tests pass.
- `cmp specs/2026-12-02/24-translate-new-x.article.fixture.html utils/testing/x-new-article.html`: fixture is verbatim.
- `grep -n 'data-article' docs/behavior.md`: the new article units are documented.

**Validation results:** Typecheck passed; all 379 targeted tests passed. The fixture is verbatim and the documentation check passed. The status-page tracer failed without the article selectors, then passed; the nested toggle and hover tracers failed until nested matches were excluded.

The rule uses shared selectors: `:has(> …)` recognizes the captured title/body sibling pair without matching a title in another container, and `:not(… *)` excludes nested blocks at the query boundary used by collection, hover, changed-text re-translation, and display marking.
