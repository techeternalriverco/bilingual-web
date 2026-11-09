# Keep links and emoji in translations

## Goal

A translation keeps the links and emoji of its original. Every inline link in a translated paragraph shows up in the translation at the matching place, looks like the original link, and goes to the same destination. Mentions, hashtags, cashtags, and URLs read exactly as in the original, such as `@AnushElangovan`. Emoji drawn as images appear in the translation as the same images.

## Why

Translations are inserted as plain text today, so every link in the original disappears from its translation: @mentions, #hashtags, and URLs on X, and ordinary links in articles. The model also rewrites or drops link text it should keep. In one X post, "the AMD 495 that @AnushElangovan gave me" came back as "AMD 給我的那台" (the one AMD gave me), losing both the person and the link. A reader who relies on the translation loses who is being talked about and where the post points. X draws emoji as images, which are also missing from translations, for the same reason.

## Scope

- **Links, on every site and every translation path** (toggle, `always`, content added later, hover, Retry, and X re-translation of expanded posts). Each `a[href]` in a paragraph's own text appears as a link in its translation, at the place the translation puts that text.
- A link in the translation copies the original link's `href`, `target`, `rel`, and `class`, so it looks the same and opens the same destination with ordinary navigation.
- Link text that is an @mention, #hashtag, $cashtag, or URL is kept exactly as in the original. Other link text, such as "read the full report", is translated like the rest of the paragraph.
- **Emoji images, on every site.** An inline image in a paragraph's own text whose `alt` is an emoji appears in the translation as a copy of that image, at the matching place. Other images are not carried into translations.
- **Imperfect replies.** When the model's reply loses, duplicates, reorders, or garbles link or emoji markers, every link and emoji that can still be matched is restored. The rest is shown as plain text or left out. The translation is always shown: no retry and no error.
- The source format sent for translation changes, so paragraphs containing links or emoji images are translated afresh once instead of answered from the cache. This is expected.
- `docs/behavior.md` states the rules above in the sections they touch.

## Out of scope

- Bold, italic, inline code, and every other inline formatting besides links and emoji images.
- In-app navigation for links in translations, such as X's single-page routing, and host link behaviour like X's hover cards. A full page load on click is acceptable.
- Clicking a translated link by forwarding the click to the original link.
- Images other than emoji, such as icons, avatars, or images with descriptive `alt` text.
- Retrying when markers are lost.
- Clearing or migrating existing cache entries.
- New settings or options.

## Acceptance

1. A paragraph containing `<a href="https://x.com/AnushElangovan">@AnushElangovan</a>` gets a translation that contains a link with the same `href`, `target`, `rel`, and `class`, whose text is exactly `@AnushElangovan`.
2. Link text that is a #hashtag, $cashtag, or URL is kept verbatim in the translation, with its link.
3. A paragraph with an ordinary link such as `<a href="/report">read the full report</a>` gets a translation in which that link keeps its `href` and its text is translated.
4. A paragraph with several links gets a translation with each link at the position the model's reply places it, each with its own `href`.
5. A paragraph containing an inline `<img alt="😀">` emoji image gets a translation containing a copy of that image (same `src` and `alt`) at the matching position. An inline image whose `alt` is not an emoji is not copied into the translation.
6. When the model's reply drops a marker, repeats it, or returns a malformed one, the translation is still inserted with no error and no retry. Each intact marker becomes its link or emoji, and broken ones leave plain text or nothing.
7. Links and emoji are preserved on every translation path: page toggle, an `always` rule, content added later, hover, Retry, and X re-translation of expanded post text.
8. In translation-only mode, the translation's links and emoji stay visible and clickable while the original is hidden.
9. The rule that a translation returned unchanged inserts nothing still holds for paragraphs with links or emoji.
10. Restore removes every inserted translation, including its copied links and emoji images, and leaves the page's markup byte-for-byte as before translating.
11. `docs/behavior.md` describes link preservation, verbatim mention/hashtag/cashtag/URL text, emoji image preservation, and the imperfect-reply rule.
12. On x.com, the DHH post mentioning `@AnushElangovan` translates with `@AnushElangovan` shown as a blue link in the translation that opens that profile, and a post with emoji shows the same emoji in its translation. (manual)
