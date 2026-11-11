Status: ready_for_planning
# Translate X articles

Brief: `briefs/2026-11-11/15-translate-x-articles.md`

## Problem Statement

X Articles (long-form posts) get no translation at all. On X hosts the extension collects only post text (`[data-testid="tweetText"]`), and an article's read view has none, so the page toggle, `always`, hover, and the floating button do nothing on an article, whether it is opened at `x.com/<user>/status/<id>` or `x.com/<user>/article/<id>`. Articles are where the long, substantive writing on X lives, so this is the content most worth reading bilingually.

## Solution

On X hosts, the article read view is collected like post text. The article title and each body block (paragraph, heading, ordered and unordered list item, blockquote) is its own paragraph unit, translated and shown under that block, progressively as blocks reach the viewport. Everything else follows X post behaviour: page toggle, `always`, content added later, hover over any part of a block, the floating button, both display modes, translation styles, inline errors with Retry, the cache, and links (mentions and URLs verbatim, in their original color) and emoji kept in translations. Image and video blocks, the cover image, and interface text around the article (author, handle, timestamp, counts, buttons) are never collected and stay visible in translation-only mode. Normal X posts are collected exactly as before.

## User Stories

1. As a reader of an X article on its status page, I want the article title translated, so that I know what the article is about.
2. As a reader of an X article on its standalone article page, I want the same translations as on the status page, so that both URLs behave alike.
3. As a reader, I want each body paragraph translated under its own paragraph, so that I can read original and translation side by side.
4. As a reader, I want each section heading translated under that heading, so that the structure stays readable.
5. As a reader, I want each ordered and unordered list item translated under its own item, so that lists keep their shape.
6. As a reader, I want each blockquote translated under that blockquote, so that quotes stay distinct.
7. As a reader of a long article, I want blocks translated as they approach the viewport, so that I do not pay for the whole article up front.
8. As a reader, I want article images, videos, and the cover image left untouched and still visible in translation-only mode, so that I do not lose media.
9. As a reader, I want the author name, handle, timestamp, counts, and buttons left untranslated, so that interface text is not noise.
10. As a reader, I want to translate an article with the popup toggle or the keyboard command, so that it works like any page.
11. As a reader with an `always` rule for X, I want articles translated automatically, so that I do not have to toggle each one.
12. As a reader, I want an article that X renders after the page loads to be collected as it appears, so that a slow load still gets translated.
13. As a reader, I want holding the hover modifier over any part of a block, including a link inside it, to translate only that block, so that I can translate on demand.
14. As a reader, I want hovering the title to translate only the title, so that hover is precise.
15. As a reader, I want the floating button to translate an article, so that it matches the popup.
16. As a reader in translation-only mode, I want the originals of translated blocks hidden and their translations shown, so that the article reads in my language.
17. As a reader, I want the grey and dashed-underline styles applied to article translations, so that styles behave the same as on posts.
18. As a reader, I want a failed block to show the inline error with Retry, so that I can try again.
19. As a reader, I want already translated article blocks served from the cache, so that rereading costs nothing.
20. As a reader, I want @mentions and URLs in article paragraphs (such as `@addyosmani`) kept verbatim as working links in the original link color, so that I can follow them.
21. As a reader, I want emoji in article text kept in the translation, so that the tone stays.
22. As a reader, I want normal posts, replies, and quoted posts on the same page still translated exactly as before, so that nothing else changes.
23. As a reader, I want article preview cards in timelines left as they are, so that only the read view changes.
24. As a reader, I want restore to leave the article markup byte-for-byte as before, so that the extension leaves no trace.
25. As a maintainer, I want tests built from the live article markup, so that they catch what the real site does.
26. As a maintainer, I want `docs/behavior.md` to describe article collection on X, so that later work keeps it.

## Implementation Decisions

- **Live markup.** Captured from `https://x.com/dexhorthy/status/2080697380379427275` (classes stripped, body trimmed to 20 representative blocks: 18 text blocks and 2 media sections) in `specs/2026-11-11/23-translate-x-articles.fixture.html`. The read view is `article[data-testid="twitterArticleReadView"]`: on the status page it sits inside the main post's `article[data-testid="tweet"]`; on the article page it is the main content. It holds a cover image link with `[data-testid="tweetPhoto"]`, the title `div[data-testid="twitter-article-title"]`, an action `role="group"` of buttons and counts, and `[data-testid="twitterArticleRichTextView"]` containing `div[data-testid="longformRichTextComponent"][contenteditable="false"]`, a Draft.js read-only editor. Each body block is an element with `data-block="true"`: `div` (paragraph), `h2` (inside a wrapper `div`), `li` (inside `ol` or `ul`), `blockquote`, and `section[contenteditable="false"]` for images and videos. Links (including `@mentions` with `href="https://x.com/<handle>"`) sit inside inline `div` wrappers in the block, with an inline `style="color: …"`. Author name, handle, and timestamp are outside the read view, in the surrounding post on the status page.
- **Site content rules.** The X entry's `selector` and `unitSelector` both become the list `[data-testid="tweetText"], [data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"], [data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)`. Scoping under `twitterArticleReadView` keeps timeline preview cards out (Brief Out of scope); `:not(section)` keeps media blocks out even if they ever carry text. `excludedSelector` and `retranslateChangedText` are unchanged. No other code path needs a new rule: the collector, page run filter, hover, display unit marking, and X change detection already read these two selectors.
- **Collection.** With the extended unit selector, the title and every non-media block are separate units; all descendants of a block (inline link wrapper `div`s, spans) are inline content of it, so a block's mentions and URLs are link markers in place. Blocks never nest, so no unit contains another. A media `section` and the cover image are not units and are not collected. The read view's `contenteditable="false"` does not trigger the editable exclusion (`[contenteditable]:not([contenteditable="false"])`).
- **Progressive translation and content added later.** Unchanged: each unit is registered with the viewport observer; an article rendered later is collected by the existing added-content path (`collectParagraphsIncludingRoot` with the unit selector).
- **Hover.** Unchanged code: `paragraphAt` returns the nearest enclosing unit, so hover over any part of a block, including a link, translates that block only; over the title, the title only; over a media block or interface text, the existing non-unit hover behaviour applies.
- **Display.** Unchanged code: translated article units get `data-bilingual-web-unit`, so translation-only mode hides each translated block's whole original and keeps its translation, while media sections stay visible. In bilingual mode the existing blank-line rule applies by parent tag: paragraph `div`s, the title `div`, and `blockquote`s get the blank line; `li` and `h2` do not.
- **Re-translation.** Because `selector` now covers article units, a handled article block whose own text changes is re-translated by the existing X change detection, like post text. Unchanged own text (React re-rendering the same text) triggers nothing.
- **Links and emoji.** Unchanged: Brief 12–14 rules apply (verbatim mentions and URLs, lost-link recovery, link color from the live original).
- **Cache.** Unchanged; article paragraphs are new source text.
- **Docs.** `docs/behavior.md` Site content (article read view title and body blocks are units on X; media, cover, and interface text are not collected; preview cards are not), Paragraphs (the X unit list includes article title and blocks), Display modes (translated article blocks hide their whole original; media stays visible), Hover translation (on X a pointer in an article block or title targets that unit), and every sentence that limits X re-translation to post text, rewritten to "changed X unit text (post text or article blocks)": Viewport gating ("except changed post text on X"), Dynamic content ("changed text in handled post paragraphs"; "changes outside post text are not re-translated"), the change-detection definition ("matching or inside `[data-testid=\"tweetText\"]`", described instead by the X content selector), Insertion and restore ("except changed post text on X"; "X re-translation after expansion"), Retry, and Hover translation ("except changed post text on X" sentences).

## Testing Decisions

- Good tests assert external behaviour: the text handed to `translate` and the inserted DOM. Prior art: the jsdom page translator tests with the fake `IntersectionObserver`, the `x.com` hostname, and a `translate` stub, and the live X fixtures in `utils/testing/x-posts.ts`.
- Fixture: add the captured read view to the X fixtures (for example `utils/testing/x-article.ts`) verbatim from `specs/2026-11-11/23-translate-x-articles.fixture.html`; whitespace inside the HTML may be left as is. Tests wrap it as the status page (inside `article[data-testid="tweet"]` with a user-name and timestamp element outside the read view) and as the article page (read view alone).
- Collection, both page forms: toggling sends exactly one paragraph each for the title (`Why Software Factories Fail`), every body `div` block, the `h2` (`i guess we doin loops now`), each `ol` and `ul` item, and the blockquote, each from its own block; nothing from the cover image, media sections, the action group (counts and button labels), or the author and timestamp outside the read view.
- Mentions and links: the `Thanks to @addyosmani, …` block is one paragraph with `<aN>@addyosmani</aN>` link markers in place; its translation contains `@addyosmani` as a link with the original `href` and a computed color equal to the original link's; a URL block (`Part 2 is here: https://x.com/…`) keeps its URL as a link.
- Insertion: each translation is the last child of its own block (the `li`, the `h2`, the `blockquote`, the paragraph `div`, the title `div`).
- Progressive: only blocks reported intersecting are sent.
- Hover: holding the modifier over the `@addyosmani` link sends that block only; over the title sends the title only; over a media section sends nothing.
- Translation-only mode: a translated block's original text is hidden and its translation visible; the image and video sections and the cover image keep computed `display` other than `none`.
- Posts unchanged: a page with a normal post (`anushPost`) next to the article still sends that post as one paragraph exactly as before; existing X post tests pass unchanged.
- Preview card: a `[data-testid="twitter-article-title"]` outside any read view is not collected.
- Content added later: inserting the read view after the toggle collects the article.
- Restore leaves `body.innerHTML` byte-for-byte.
- `utils/site-content.test.ts` expects the extended selector and unit selector on X hosts.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge (Brief Acceptance 1–5): on both article URLs in Chrome with the built extension, toggle, scroll to the end, and check title and every block type; translation-only mode; hover one block; `@addyosmani` link and color.

## Out of Scope

- Article preview cards in timelines (Brief Out of scope).
- Bold and italic in translations; code blocks and inline code (Brief Out of scope).
- Any change to how normal X posts are collected or translated (Brief Out of scope).
- New settings.
