# Translate only post text on X

## Goal

On X (x.com, twitter.com), translating a page shows translations only under the text of posts, replies, and quoted posts. Display names, @handles, timestamps, view and engagement counts, and X's own interface labels stay as they are. On every site, a paragraph whose translation is identical to its original no longer shows a duplicate copy of itself.

## Why

Today the extension treats every block with its own text as a paragraph. X's DOM puts names, handles, dates, counts, and buttons each in their own `div`, so a translated X post is buried in noise: "Uncle Bob Martin" printed twice, `@unclebobmartin` twice, "2026年11月6日晚上9:23", "觀看次數", 255 / 782 / 6.2K / 2K repeated, "查看引用貼文", "發佈你的回覆", "回覆". The reader only wants the post and its replies in their language. The noise makes the page harder to read than the original and spends OpenRouter tokens on text nobody needs translated. The identical-copy problem (names, brands, product names returned unchanged) shows up on other sites too.

## Scope

- A built-in, per-site list of the content to translate, kept in code (not user-editable). For now it holds one site: X.
- On x.com, twitter.com, and their subdomains (for example mobile.x.com), page translation collects only post text elements (`[data-testid="tweetText"]`). This covers the main post, replies, and the text of quoted posts. Nothing else on those pages is collected or sent.
- This applies to every page-translation path on those sites: the toggle (popup button and keyboard command), an `always` site rule, and content added later (infinite scroll, opening a thread).
- On those sites the post-text list decides alone: the `translateRegions` setting does not add or remove anything there.
- Hover translation is unchanged everywhere, including on X: holding the hover modifier over any paragraph still translates it.
- On every site: when a returned translation equals its original after trimming and collapsing whitespace (case and punctuation count as differences), nothing is inserted. The paragraph counts as handled: no inline error, no resend in the same run, and in translation-only mode its original stays visible.
- `docs/behavior.md` records both rules.

## Out of scope

- Translating X profile bios, X Articles (long-form posts), Community Notes, link-card titles, trend lists, or any other X text outside post text.
- Site lists for any other site (Threads, Reddit, and so on).
- An options-page UI for users to add or edit sites or selectors.
- Generic heuristics that skip numbers, dates, @handles, buttons, or `time` elements on other sites.
- Restricting hover translation to post text.
- Fuzzy "same as original" checks (ignoring case, punctuation, or near-matches).

## Acceptance

1. On a page whose hostname is `x.com`, `twitter.com`, or a subdomain of either, page translation collects only paragraphs inside `[data-testid="tweetText"]` elements; a test with X-like markup shows display name, @handle, timestamp, view count, engagement counts, and button labels are never collected or sent.
2. On those hostnames, a post's text, a reply's text, and a quoted post's text are each collected and translated.
3. On those hostnames, post text inside a landmark that `translateRegions` disables (for example `aside`) is still collected, and non-post text inside an enabled region is still not collected.
4. Content added after the page is translated on those hostnames (new replies, scrolled-in posts) follows the same rule: only post text is collected.
5. The toggle and an `always` site rule both follow the rule on those hostnames.
6. On those hostnames, hover translation over a non-post paragraph (for example a display name) still translates it.
7. On hostnames not in the list (including lookalikes such as `notx.com` or `x.com.example.org`), paragraph collection behaves exactly as before.
8. On any site, a translation that equals its original after trimming and collapsing whitespace inserts no translation and no inline error, is not sent again in the same run, and in translation-only mode leaves the original visible; a translation that differs only in case or punctuation is still shown.
9. `docs/behavior.md` documents the per-site post-text rule for X (hostnames, what is collected, that `translateRegions` is ignored there, that hover is unaffected) and the identical-translation rule.
10. `pnpm compile` and `pnpm test` pass.
11. Loading the built extension, translating a post page on x.com shows translations only under the post text and reply text; names, handles, date, counts, and buttons appear once and untranslated. (manual)
