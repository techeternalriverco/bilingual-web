Status: ready_for_planning
# Translate posts and articles on the new X

Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate Posts and Articles on the New X.md`

## Problem Statement

On x.com, Translate page does nothing. X rewrote its frontend: every `data-testid` the built-in X site-content rule depends on (`tweetText`, `twitterArticleReadView`, `twitter-article-title`, `longformRichTextComponent`) is gone, and the page keeps only `SearchBox_Search_Input`. Because on X hosts the site rule alone decides what is collected, the extension collects 0 paragraphs, sends 0 translation requests, and shows no error. A user who toggles translation on a timeline, a post, or an X Article sees no change and no hint why.

## Solution

On X hosts, posts and X Articles are found again by semantic markup, not by styling classes:

- Post text (main posts, replies, quoted posts) is each `[dir="auto"][lang]` element inside an `article`.
- An X Article's title is `[data-article-part="title"]` when it belongs to a read view that also holds the article body, and each body block (`p`, `h1` to `h6`, `li`, `blockquote`) inside `[data-article-body-html]` is its own unit, on both the status page and the standalone article page.
- The old `data-testid` selectors stay in the rule as a fallback, so a page still served in the old markup keeps working exactly as before.

If X changes its markup again and the X rule still matches nothing 5 seconds after a page run starts, that run switches once to collecting the page with the generic page logic (block tags, page-region skip), the same way as on any unlisted site, so the extension never again silently translates nothing.

## User Stories

1. As an X reader on the home timeline, I want Translate page to translate every post's text, so that I can read my timeline bilingually again.
2. As an X reader on a profile page, I want each post translated, so that profiles work like the timeline.
3. As an X reader on a single-post page, I want the main post and each reply translated, so that I can follow the conversation.
4. As an X reader, I want a quoted post's text translated as its own unit, so that the quote and the quoting post each get their own translation.
5. As an X reader, I want each post translated once, not twice, so that I do not see duplicate translations.
6. As an X reader, I want names, handles, timestamps, counts, buttons (including the "Show more" button inside post text), navigation, and the search box left untranslated, so that interface text does not clutter the page.
7. As an X reader, I want @mentions and URLs in a post to stay links in the translation, as before, so that I can still follow them.
8. As an X reader, I want posts that appear as I scroll to be translated as they approach the viewport, so that infinite scroll keeps working.
9. As a reader of an X Article on its status page, I want the title translated, so that I know what the article is about.
10. As a reader of an X Article on its standalone article page, I want the same translations as on the status page, so that both URLs behave alike.
11. As a reader of an X Article, I want each paragraph, heading, list item, and quote translated under itself, while code blocks stay untranslated as on every site, so that I can read original and translation side by side.
12. As a reader of an X Article, I want each block translated exactly once, so that nested markup never duplicates a translation.
13. As a reader of an X Article, I want the cover image, inline images, and the byline (read time) left as they are, so that media and interface text are untouched.
14. As a reader of an X Article, I want the post text that accompanies the article translated like any post, so that nothing on the page is missed.
15. As a reader of a long article, I want blocks translated as they reach the viewport, so that I do not pay for the whole article up front.
16. As an X reader in translation-only mode, I want translated originals hidden and media still visible, as before, so that the page reads in my language.
17. As an X reader on a page still served in the old markup, I want translation to work exactly as in 0.7.0, so that the fix breaks nothing.
18. As an X reader, if X changes its markup again so that the X rule finds nothing, I want Translate page to translate the page with the generic logic, so that the extension still does something useful instead of nothing.
19. As an X reader in that fallback, I want page-level headers, footers, navigation, and sidebars skipped as on any other site, so that the fallback is no noisier than an ordinary page.
20. As an X reader, I want restore to leave the page markup byte-for-byte as before, as on every page, so that the extension leaves no trace.
21. As a maintainer, I want test fixtures captured from the live new X markup for the timeline, a single post, and an X Article, so that tests catch what the real site does.
22. As a maintainer, I want no X selector to depend on a styling class, so that X's frequent restyles do not break translation.
23. As a maintainer, I want `docs/behavior.md` to describe the new X units and the fallback, so that later work keeps them.

## Implementation Decisions

- **Live markup.** Captured on 2026-12-02 from Lester's logged-in session (X `data-app-version` `c1ac4fa5…`), with `class`, `style`, `id`, `srcset`, SVG bodies, and comments stripped and image URLs replaced. Fixtures:
  - `specs/2026-12-02/24-translate-new-x.timeline.fixture.html`: four home-timeline `article`s, two plain and two quoting another post (a nested `article`).
  - `specs/2026-12-02/24-translate-new-x.status.fixture.html`: a single-post page's main post and first reply.
  - `specs/2026-12-02/24-translate-new-x.article.fixture.html`: the X Article status-page `article` (accompanying post text, `[data-article-part]` cover, title `h1`, byline, and body), with the body trimmed to 14 representative top-level blocks: `p` (including bold-only), `hr`, `h2`, `h3`, a `figure` with an image, an `ol` and a `ul` of `li` (text in `b`/`span`, no `p`), a table wrapper `div` whose `th`/`td` cells each hold a `p`, and a `blockquote`. The body also holds a `style` element (trimmed) before `[data-article-body-html]`.
- **What the live markup shows.**
  - Post text is a `div` with `dir="auto"` and a `lang` attribute inside an `article`. A quoted post is a nested `article` with its own text `div`. No post-text element contains another; every captured `article [dir="auto"][lang]` on timeline, profile, post, and article pages was post text. Display names carry `dir="auto"` without `lang`.
  - On the standalone article page (`/<user>/article/<id>`) the read view is not inside an `article`; on the status page it is.
  - X Article body blocks carry no `lang` attribute, so the post selector does not reach them; the article selectors are needed.
- **Site content rule (the contract).** The X entry's `selector` and `unitSelector` both become the union of:
  1. new post text: `article [dir="auto"][lang]`;
  2. new article title: `[data-article-part="title"]`, only when the same read view also holds `[data-article-part="body"]`, so a timeline article preview card that might reuse the title attribute stays uncollected, as `docs/behavior.md` already promises;
  3. new article body blocks: each `p`, `h1` to `h6`, `li`, `blockquote` inside `[data-article-body-html]`, excluding any such element that is inside another such block, so each block is one unit (for example a `p` inside an `li` or `blockquote` belongs to the enclosing block). `pre` is not a unit: code blocks stay excluded by the site-wide paragraph exclusion, which the Brief's "code blocks" Scope item is read against (see Decisions in the run report);
  4. the 0.7.0 selectors unchanged (old post text and old article read view), as the fallback for old markup.

  No part uses a class name. The exactly-once rule holds on every path that uses the unit selector: initial collection, content added later, hover, changed-text re-translation, and display unit marking. A block inside another block is never a unit on any of them. The implementer picks how to express it (a selector or a shared predicate) and records why.
- **Interface buttons inside post text.** On the new markup X renders the "Show more" control as a `button` inside the post-text element. `excludedSelector` gains a semantic selector for buttons inside new post text (no class names), so their label is never sent and stays visible in translation-only mode; the old `tweet-text-show-more-link` entry stays for old markup. `retranslateChangedText` keeps its value.
- **Units.** Each match is one paragraph unit with today's X unit rules: all descendants are inline content of the unit, mentions and URLs are link markers in place, and the X unit overrides only the block-tag and own-text rules (exclusions such as inline `code` and the editable exclusion still apply). No unit is collected twice through a nested match, including a quoted post inside a post and a block inside a block.
- **Generic fallback.** Every page run on an X host (page toggle, keyboard command, floating button, `always` rule) starts with the X rule, as today, including content added later. If 5 seconds (5000 ms) after the run starts no element under `document.body` has matched the X `selector` at any point in the run, the run switches once, one way, to the generic collection for the rest of its life, exactly as on a site outside the built-in list: the fixed block-tag paragraphs under `document.body`, the page-region skip from the run's `translateRegions` snapshot, viewport gating, and content added later. Once any X unit has matched, the run never switches. A run in fallback never switches back. The 5-second wait lets X's single-page app render its posts after `document_idle`, so an `always` rule does not fall back on an X page that is still loading. Hover, the X change detection (`retranslateChangedText`), and display unit marking keep using the X rule unchanged; the fallback concerns page-run collection only. Restore and toggling again start a new run, which decides afresh. A stopped run cancels its pending switch.
- **Unchanged.** Translation requests, batching, prompts, cache, link and emoji handling, display modes and styles, inline errors and Retry, the floating button, the popup, settings, and rules for other sites.
- **Docs.** `docs/behavior.md`: Site content (the new X units: post text by `dir`/`lang` inside `article`, article title and body blocks by `data-article-*` markup on both URLs, the old `data-testid` units kept for old markup, no class-name selectors, the "Show more" button exclusion, and the generic fallback after 5 seconds with no X unit), the sentence that the X selector decides alone and `translateRegions` is ignored (now: except in fallback), Page regions (also applies to an X run in fallback), Paragraphs (the X unit list), Dynamic content and changed-text re-translation (the X units they name), Hover translation (the X units it names, and the "Show more" sentence), and any other sentence that names `[data-testid="tweetText"]` or `twitterArticleReadView` as the only X units.

## Testing Decisions

- Good tests assert external behaviour: the text handed to `translate` and the inserted DOM. Prior art: the jsdom page translator tests with the fake `IntersectionObserver`, the `x.com` hostname, and a `translate` stub (`utils/page-translator.test.ts`), and the live X fixtures in `utils/testing/x-posts.ts` and `utils/testing/x-article.ts`. Layer: integration through `createPageTranslator`, plus the unit test of `siteContentRules`.
- Fixtures: add the three new captures to `utils/testing/` verbatim from the Spec's fixture files; keep the existing old-markup fixtures and their tests.
- New timeline (Acceptance 1): toggling on the timeline fixture sends exactly one paragraph per post text, quoted posts included, each from its own element, and nothing else: no display name, handle, timestamp, count, button label, or the "Show more" button text inside the first post, and nothing from a navigation or search-box shell placed around the articles in the test. In translation-only mode the "Show more" button stays visible.
- New single post: the main post and the reply are each sent once.
- New article, status page and standalone page (Acceptance 2): toggling sends the title once, each body `p`, `h2`, `h3`, `li`, `blockquote` once (table cell `p`s once each), the accompanying post text once, and nothing from the cover, figure, byline, `hr`, or the `style` element. Add a nested case (a `p` inside an `li` and inside a `blockquote`) that is sent once, from the outer block, by toggle, by content added later, and by hover over the inner `p` (one translation, on the outer block). A `pre` in the body is not sent. Each translation is inserted as the last child of its own unit. The standalone page wraps the read view without an `article`. A `[data-article-part="title"]` with no article body in its read view (a preview card) is not sent.
- Old markup (Acceptance 3): every existing X post and X Article test passes unchanged.
- Fallback (Acceptance 4), with fake timers: on an `x.com` page with text in ordinary block elements and no element matching the X rule, nothing is sent before 5 seconds; after 5 seconds toggling has sent that text by the generic rules and skipped a `nav` or `header` region as on an unlisted site; on the same host with at least one X unit present, non-unit text is still not sent, before or after 5 seconds.
- Switch timing: X units added within 5 seconds of the run start (an empty body at toggle, as in the existing added-later tests) keep the run on the X rule for good; units added after the switch are collected by the generic rules; restoring before 5 seconds cancels the switch; after restore, a new toggle with units present uses the X rule.
- No class dependence (Acceptance 5): `utils/site-content.test.ts` asserts the new rule and that no selector in the X entry contains a `.` class selector or `[class` attribute selector.
- Restore leaves `body.innerHTML` byte-for-byte, on the new fixtures and in fallback.
- Repo-wide (Acceptance 6): `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge (Acceptance 7): in Ego lite, logged in to X, with the new build loaded, toggle Translate page on the home timeline, a single-post page, and https://x.com/ErwinWu000/status/2127418399672463751 (title and body), and on `/ErwinWu000/article/2127418399672463751`.

## Out of Scope

- Hover translation on X and the "Show more" link exclusion beyond keeping them no worse than today; any gap goes to the backlog (Brief Out of scope).
- Selecting by styling classes (Tailwind, `font-article`, `whitespace-pre-wrap`).
- Rules for sites other than x.com and twitter.com.
- Changes to translation requests, prompts, models, the OpenRouter key flow, or the popup.
- Publishing to the Chrome Web Store.
