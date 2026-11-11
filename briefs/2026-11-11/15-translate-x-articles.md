# Translate X articles

## Goal

X Articles (long-form posts) get translated like X posts do. Opening an article, whether at `x.com/<user>/status/<id>` or `x.com/<user>/article/<id>`, the article title and every body paragraph, heading, list item, and blockquote get their own translation under them, through the same triggers, display modes, and styles as X posts.

## Why

X Articles are where long, substantive writing on X lives, and they are exactly the content Lester most wants to read bilingually. Today the extension translates nothing in them: on X it only collects post text (`[data-testid="tweetText"]`), and an article's body has none, so the page toggle, `always`, hover, and the floating button all do nothing on an article.

## Scope

- On X hosts, the article read view is collected on both URL forms: the status page (article inside the main post) and the standalone article page.
- The article title is translated.
- Each body block is its own paragraph unit, translated and shown under that block: paragraphs, headings, list items (ordered and unordered), and blockquotes. Long articles translate progressively as blocks reach the viewport, like other paragraphs.
- Everything else matches X post behaviour: page toggle (popup and keyboard command), `always` site rules, content added later, hover translation over any part of a block, the floating button, bilingual and translation-only modes, translation styles, inline errors with Retry, the cache, and keeping links (including @mentions and URLs, verbatim and in link color) and emoji in translations.
- Media blocks (images, video) are left untouched and stay visible in translation-only mode.
- Interface text around the article (author name, handle, timestamps, counts, buttons) is not translated, same as for posts.

## Out of scope

- Article preview cards in timelines (cover, title, summary); only the article read view is in scope.
- Bold and italic in translations; translations stay plain text with links and emoji only.
- Code blocks and inline code in articles: no special detection or handling.
- Inline code appearing in translations on any site.
- Changes to how normal X posts are collected or translated.

## Acceptance

1. On `https://x.com/dexhorthy/status/2080697380379427275`, toggling translation translates the title "Why Software Factories Fail" and, after scrolling to the end, every body paragraph, heading, list item, and blockquote, each with its translation under its own block. (manual)
2. On `https://x.com/dexhorthy/article/2080697380379427275`, the same holds. (manual)
3. In translation-only mode on that article, originals of translated blocks are hidden, translations and images stay visible. (manual)
4. Hovering a body block with the hover modifier translates only that block. (manual)
5. @mentions and links inside article paragraphs (for example `@addyosmani`) appear in the translation as working links with their original text and link color. (manual)
6. Tests cover collection from a fixture of the article read view: title and each block type become separate units, media blocks and interface text are not collected, and normal X posts on the same page are still collected as before.
7. `docs/behavior.md` describes article collection on X.
