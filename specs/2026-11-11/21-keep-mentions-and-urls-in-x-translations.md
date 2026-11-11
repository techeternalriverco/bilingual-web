Status: ready_for_planning
# Keep mentions and URLs in X translations

Brief: `briefs/2026-11-11/13-keep-mentions-and-urls-in-x-translations.md`

## Problem Statement

On live x.com, translations of posts lose their @mentions and URLs. X wraps every @mention in an inline `div` inside the post text, and the extension treats that `div` as a paragraph of its own, so the mention is cut out of the post's text before translation and the model never sees it. URLs that do reach the model as link markers can still vanish when the model drops the marker together with its text, because a lost marker leaves nothing behind. The earlier tests used simplified markup, so neither failure showed.

## Solution

On x.com and twitter.com, a post's text (`[data-testid="tweetText"]`) is translated as one paragraph: every element X places inside it, including the `div` around a mention, is inline content of that paragraph and never a paragraph of its own. The mention therefore reaches the model as a link marker in its place in the sentence. On every site and every path, a verbatim link (an @mention, #hashtag, $cashtag, or URL, as Brief 12 defines it) whose marker the reply loses or garbles is recovered: its exact text in the translation becomes the link, or, if the text is gone too, the link is appended at the end after a space. A verbatim link never appears twice in one translation. Ordinary translated-text links keep Brief 12's behaviour.

## User Stories

1. As a reader on X, I want a post with an @mention translated as one paragraph, so that the translation keeps the sentence whole.
2. As a reader on X, I want the @mention shown as a link in its place in the translated sentence, so that I know who is talked about.
3. As a reader on X, I want no separate translation stacked under a mention, so that the post does not show fragments.
4. As a reader on X, I want URLs in a post shown as links in the translation, so that I can open where the post points.
5. As a reader, I want a mention, hashtag, cashtag, or URL the model dropped still shown as a link, so that I never lose it.
6. As a reader, I want a recovered link placed on its exact text when the translation still has that text, so that it sits in the sentence.
7. As a reader, I want a recovered link appended at the end when its text is gone, so that it is still there.
8. As a reader, I want a recovered link to look and go exactly like the original, so that it behaves like any other link.
9. As a reader, I want each mention or URL at most once in the translation, so that garbled or repeated markers do not duplicate it.
10. As a reader, I want ordinary translated links ("read the full report") whose marker is lost to behave as before, so that the change stays narrow.
11. As a reader on X, I want hovering anywhere in a post, including over a mention, to translate the whole post, so that hover matches page translation.
12. As a reader on X, I want expanding a post with "Show more" to keep its mentions and URLs in the re-translation, so that the full post is complete.
13. As a reader on X in translation-only mode, I want the whole original post, mentions included, hidden while its translation shows, so that the original does not leak through.
14. As a reader, I want restore to leave X post markup byte-for-byte as before, and an unchanged reply to insert nothing, so that existing guarantees hold.
15. As a maintainer, I want tests to use the live X post markup, so that they catch what the real site does.
16. As a maintainer, I want `docs/behavior.md` to describe the X paragraph rule and the lost-verbatim-link rule, so that later work keeps them.

## Implementation Decisions

- **Site content rules.** The X entry's content selector `[data-testid="tweetText"]` also becomes its **paragraph unit**: the X entry gains `unitSelector: '[data-testid="tweetText"]'`, returned by the site content lookup, so the collector and translator can use it. Other sites have no unit and keep today's collection exactly (Brief Out of scope).
- **Collector, X unit.** The paragraph collector accepts an optional unit selector. With a unit:
  - candidates are the elements matching the unit (the root itself when it matches, for content added later), not the block-tag list; an added node inside an existing unit also yields that enclosing unit (`node.closest(unit)`), so a post whose text X fills in later is still collected, and registering the same unit twice stays a no-op;
  - inside a unit, descendants matching the block tags are walked as inline content: their text, links, emoji, and line breaks are part of the unit's own text, and they are never paragraphs of their own;
  - exclusions (inline `code`, `.notranslate`, the Show more link, the extension's own nodes) still apply inside the unit;
  - elements outside any unit on X are not collected by page translation, exactly as today's site-content filter.
  Without a unit, nothing changes.
- **Hover and change detection on X.** `paragraphAt` with a unit returns the nearest enclosing unit when the target is inside one, so hover over a mention translates the whole post, and X change detection recomputes the whole post. A target outside any unit on X keeps today's block-tag hover behaviour.
- **Translation-only display.** On a unit paragraph, nested block-tag children are original content, not separate paragraphs, so translation-only mode must hide them too. The page display marks a unit paragraph with the extension-owned attribute `data-bilingual-web-unit` (added with the translated mark and removed with it and on restore) and the stylesheet hides every child of a translated unit except its translation, error, spinner, and excluded content. Bilingual mode is unchanged; the unit is a `div`, so the blank-line rule applies as before.
- **Lost verbatim link recovery (all sites, all paths).** After building a translation, for each verbatim link item that is safe (`http:`, `https:`, `mailto:`) and was not restored from an intact marker:
  1. find the first occurrence of the link's exact text (the collector's unmarked, normalised link text, the same value used for the verbatim test, stored on the link item as `text` and carried by the session's item snapshot; for example `@AnushElangovan`, or `https://arewearmyet.com` because the `aria-hidden` `https://` span is part of it). Only this exact text matches: a shortened form such as `arewearmyet.com` does not, and then the link is appended (Brief: exact text; smarter placement is Out of scope) in a text node of the built translation that is not inside a restored link, and replace that occurrence with the link;
  2. otherwise append a space and the link at the end of the translation.
  The recovered link is built exactly like a restored one: new `a` with `href`, `target`, `rel`, `class` copied when present, content a clone of the original's child nodes without `id`s. Recovery runs in item order, so earlier links claim earlier text.
- **At most once.** A repeated marker of an already restored verbatim link drops its inner content instead of leaving it as plain text, and recovery never adds a link whose item was already restored. A garbled marker leaves its inner text as plain text (Brief 12), which recovery then turns into the link in place; but when that verbatim item was already restored from an intact marker elsewhere, the garbled marker's inner text is dropped too, so the text never shows twice.
- **Ordinary links.** Non-verbatim links with lost markers keep Brief 12's behaviour (inner text as plain text, or nothing) and are never appended. Emoji are not recovered (Brief Out of scope).
- **Returned unchanged.** Unchanged: the comparison ignores markers, so it holds for X posts with mentions.
- **Cache.** Code unchanged; X posts with mentions now send different text and miss the old cache once. No migration.
- **Missing-URL root cause.** Not decidable in an isolated checkout; it is a manual check after merge (below). The recovery rule makes the URL show as a link whatever the model does with its marker.
- **Docs.** `docs/behavior.md` Site content (X post text is one paragraph; inline wrappers are part of it; hover targets the whole post), Paragraphs (the X unit exception to the block-tag list), Display modes (translation-only hides a unit's whole original), Insertion and restore (lost verbatim link recovery, at most once, ordinary links unchanged), Hover translation (on X the paragraph is the enclosing post text, not the nearest block-tag element), and Translation cache (X posts with mentions miss the old cache once). Sentences to rewrite: Site content's "Paragraph tags, own-text rules … stay unchanged" and Display modes' "Nested blocks (their own paragraphs) … stay visible", each with the X unit exception.

## Testing Decisions

- Good tests assert external behaviour: the text handed to `translate` and the inserted DOM. Prior art: the jsdom page translator tests with the fake `IntersectionObserver`, the `x.com` hostname, and a `translate` stub; the paragraph collector tests; the inline-translation cases in the page translator tests.
- Fixtures: the two live post snippets from the Brief's Why section, verbatim (class lists may stay trimmed as in the Brief), wrapped as needed in an `article`.
- `@AnushElangovan` post: page toggle sends exactly one paragraph whose text contains `<aN>@AnushElangovan</aN>` between "AMD 495 that" and "gave me"; no request contains a separate mention paragraph.
- `@ASUS` post: one paragraph whose text contains link markers for `@ASUS` and the URL (`https://arewearmyet.com`) in place.
- Markers kept: the translation contains `@AnushElangovan`, `@ASUS`, and the URL as links with the original `href`, `target`, `rel`, `class` and exact text (the URL keeps its `aria-hidden` `https://` span).
- Marker dropped, text kept: the text becomes the link in place, exactly one link, no extra plain copy.
- Marker and text dropped: the link is appended at the end after a space.
- Garbled and repeated markers: the verbatim link appears exactly once, as a link.
- Ordinary link with a lost marker: plain text or nothing, not appended (on a non-X `p` fixture).
- Hover: holding the modifier over the mention sends the whole post once.
- X expansion: after "Show more" changes the post text to include another mention, the re-translation keeps every mention and URL by the same rules.
- Translation-only: the mention `div` of a translated post is hidden; the translation's links stay visible.
- Restore after each case leaves `body.innerHTML` byte-for-byte; an unchanged reply inserts nothing.
- Non-X: a `p` containing a nested `div` is still collected as two paragraphs, as today.
- Existing tests rewritten to the unit rule: `utils/page-translator.test.ts` "collects nested post paragraphs with unchanged own-text and exclusion rules" (renamed; the nested `p` becomes part of the post's text in document order, e.g. `'Outer inline Nested <a1>post</a1>. Inline landmark text.'`) and "reveals only the changed original in translation-only mode…" (the nested paragraph is no longer sent separately and is hidden with its post); `utils/site-content.test.ts` expects `unitSelector` on X hosts and none elsewhere.
- Garbled next to intact: a reply with a garbled and an intact marker for the same verbatim link shows its text once, as the link.
- Late-filled post: children added into an existing empty post-text element while translated register the post once and send it.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual after merge (Brief Acceptance 11 and 12): on live x.com in Chrome with the built extension, translate both posts and confirm `@AnushElangovan`, `@ASUS`, and `arewearmyet.com` are blue links opening the original destinations. To confirm why the URL went missing in 0.5.0, inspect the background service worker's OpenRouter request and reply for the `@ASUS` post (DevTools → extension service worker → Network) and record whether the reply dropped the URL marker; record the confirmed cause in the Brief report.

## Out of Scope

- Changing paragraph detection on other sites, or judging blocks by computed `display` (Brief Out of scope).
- Recovering lost ordinary links or emoji; retrying on lost markers; smarter placement than matching text or the end (Brief Out of scope).
- In-app navigation and hover cards; cache clearing; new settings (Brief Out of scope).
