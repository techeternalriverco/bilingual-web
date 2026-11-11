# Keep mentions and URLs in X translations

## Goal

On x.com, a translated post shows every @mention and URL of the original as a working link, in the same place in the sentence. When the model's reply loses a mention, hashtag, cashtag, or URL, the translation still shows it as a link, so a reader never loses who is talked about or where the post points.

## Why

Brief 12 (`briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md`, version 0.5.0) was meant to keep links in translations. On live x.com it does not. Lester tested 0.5.0 in Chrome: @mentions and URLs are missing from translations.

- **Mentions.** X wraps every @mention in an inline `<div>` inside the post text (markup below, captured from live x.com on 2026-11-11). The extension treats that `div` as a separate paragraph, so the mention is cut out of the post's text before translation. The model never sees `@AnushElangovan`, and "the AMD 495 that @AnushElangovan gave me" still translates without the person.
- **URLs.** A URL in a post is a direct child of the post text, and a unit test with live markup shows it is sent as a link marker and restored correctly when the reply keeps the marker. Lester saw the URL text missing entirely. The likely cause is the model dropping the marker together with its text. Brief 12's rule then leaves it out. This is not confirmed on live x.com yet.
- **Why tests passed.** Brief 12's tests used `<p>…<a>@AnushElangovan</a>…</p>`, not X's real markup. The only check against live x.com was manual and was not done.

Live markup of the two posts (long class lists trimmed):

```html
<div dir="auto" lang="en" data-testid="tweetText"><span>Local AI is getting really good. Omarchy 4.6 will make it trivial to get started by recommending the very best model that's available for your machine. This is Flash Next on the insane AMD 495 that </span><div class="css-g5y9jx r-xoduu5"><span class="r-18u37iz"><a dir="ltr" href="/AnushElangovan" role="link" style="color: rgb(29, 155, 240);">@AnushElangovan</a></span></div><span></span><span> gave me. Shockingly capable.</span></div>
```

```html
<div dir="auto" lang="en" data-testid="tweetText"><span>Omarchy on Apple Silicon has gotten a lot of attention, but our efforts to make all Snapdragon PCs compatible is really taking off too. I personally now also have a </span><div class="css-g5y9jx r-xoduu5"><span class="r-18u37iz"><a dir="ltr" href="/ASUS" role="link" style="color: rgb(29, 155, 240);">@ASUS</a></span></div><span> Zenbook 14 and 16 running with Omarchy in addition to the BlueChip. Please help! </span><a dir="ltr" href="https://t.co/YQV5XbUj1f" rel="noopener noreferrer nofollow" target="_blank" role="link" style="color: rgb(29, 155, 240);"><span aria-hidden="true">https://</span>arewearmyet.com</a></div>
```

## Scope

- **One X post, one paragraph.** On x.com and twitter.com, a post's text is translated as one paragraph. Inline wrappers X places inside it, including the `div` around each @mention, are part of that paragraph's text and never paragraphs of their own. The mention reaches the model as a link marker in its place in the sentence.
- **Lost verbatim links come back.** This covers every link whose text is kept verbatim (an @mention, #hashtag, $cashtag, or URL, as Brief 12 defines it), on every site and every translation path. When the reply drops the link's marker or garbles it so it cannot be matched:
  - If the link's exact text appears in the translation outside any restored link, its first such occurrence becomes the link.
  - Otherwise the link is appended at the end of the translation, after a space.
  - Either way it is a link like any restored one: same `href`, `target`, `rel`, and `class` as the original, and its text exactly as in the original.
  - It never appears twice in one translation.
- **Ordinary links unchanged.** Links whose text is translated (such as "read the full report") keep Brief 12's behaviour when their marker is lost.
- **Real markup in tests.** The automated checks for X use the live post markup shown under Why as fixtures.
- **Root cause of the missing URL.** The Firstmate confirms on live x.com why the URL went missing and records it in the report. If the cause is something other than the model dropping the marker, the URL must still show as a link in the translation (Acceptance 6).
- `docs/behavior.md` states the X paragraph rule and the lost-verbatim-link rule in the sections they touch.

## Out of scope

- Changing how paragraphs are found on sites other than x.com and twitter.com, including judging blocks by computed CSS `display`.
- Restoring lost ordinary (translated-text) links, or emoji whose markers are lost.
- Retrying a translation when markers are lost.
- Placing a recovered link anywhere smarter than its matching text or the end of the translation.
- In-app navigation and X hover cards on translated links (still out of scope, as in Brief 12).
- Clearing or migrating cached translations.
- New settings or options.

## Acceptance

1. For the `@AnushElangovan` post markup under Why, the extension sends one paragraph for the post. Its text contains `@AnushElangovan` as a link marker between "AMD 495 that" and "gave me". No separate paragraph is sent for the mention.
2. For the `@ASUS` post markup under Why, the one paragraph sent contains both `@ASUS` and `arewearmyet.com` as link markers in their places.
3. When the reply keeps the markers, the translation of each post contains `@AnushElangovan` / `@ASUS` and the URL as links with the original's `href`, `target`, `rel`, and `class`, and text exactly as in the original.
4. When the reply drops a verbatim link's marker but keeps its exact text (such as `@AnushElangovan`), that text becomes the link in place, and the link appears exactly once.
5. When the reply drops a verbatim link's marker and its text, the link is appended at the end of the translation, after a space, as a link with the original's attributes and text.
6. A verbatim link whose marker is garbled or repeated still appears exactly once in the translation, as a link.
7. An ordinary link whose marker is lost behaves as in Brief 12 (plain text or left out), and is not appended.
8. Restore still leaves X post markup byte-for-byte as before translating, and the rule that an unchanged translation inserts nothing still holds.
9. X re-translation of expanded posts ("Show more") keeps the mentions and URLs of the expanded text by the same rules.
10. `docs/behavior.md` describes the X paragraph rule and the lost-verbatim-link rule.
11. The report states the confirmed cause of the missing URL on live x.com. (manual)
12. On live x.com in Chrome, both posts above translate with `@AnushElangovan`, `@ASUS`, and `arewearmyet.com` shown as blue links that open the same destinations as the originals. (manual)
