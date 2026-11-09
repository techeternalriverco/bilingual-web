Status: ready_for_planning
# Translate only post text on X

Brief: `briefs/2026-11-09/08-translate-only-post-text-on-x.md`

## Problem Statement

On X (x.com, twitter.com) every `div` with its own text counts as a paragraph, so a translated post page is buried in translations of display names, @handles, timestamps, view and engagement counts, and X's own button labels ("回覆", "查看引用貼文", "發佈你的回覆"). Lester only wants the post and its replies in his language. The noise makes the page harder to read than the original and spends OpenRouter tokens on text nobody needs translated.

## Solution

The extension carries a built-in, per-site list of the content to translate. For now it holds one site: X. On x.com, twitter.com, and their subdomains, page translation collects only post text (`[data-testid="tweetText"]`): the main post, replies, and the text of quoted posts. Everything else on those pages is left as it is and never sent. The rule applies to the toggle, an `always` site rule, and content added later. The `translateRegions` switches do nothing on those sites. Hover translation is unchanged everywhere, X included.

## User Stories

1. As a reader on x.com, I want only post text translated, so that the page stays readable.
2. As a reader on x.com, I want display names left untranslated and shown once, so that I can still tell who wrote a post.
3. As a reader on x.com, I want @handles left as they are, so that they stay recognisable.
4. As a reader on x.com, I want timestamps left as they are, so that they are not duplicated.
5. As a reader on x.com, I want view counts and engagement counts left as they are, so that numbers are not printed twice.
6. As a reader on x.com, I want X's own button and interface labels left as they are, so that the interface does not double up.
7. As a reader of a thread, I want the main post's text translated, so that I can read it in my language.
8. As a reader of a thread, I want every reply's text translated, so that I can follow the discussion.
9. As a reader of a quote post, I want the quoted post's text translated too, so that I understand what is being quoted.
10. As a reader on twitter.com, I want the same rule as on x.com, so that old links behave the same.
11. As a reader on mobile.x.com or another subdomain of x.com or twitter.com, I want the same rule, so that every X host behaves the same.
12. As a reader scrolling an X timeline or opening a thread, I want posts that load later translated by the same rule, so that new posts get translated and new noise does not.
13. As a reader with an `always` rule for x.com, I want automatic translation to follow the same rule, so that every path agrees.
14. As a reader who toggles with the popup or `Alt+A` on X, I want the same rule, so that both toggles behave the same.
15. As a reader on X, I want post text in a sidebar landmark (for example a quoted post shown in `aside`) translated even though Sidebar is off, so that no post text is lost to the region switches.
16. As a reader on X, I want non-post text inside a region I enabled to stay untranslated, so that the region switches never bring the noise back.
17. As a reader on X, I want hover translation to still work on any paragraph, so that I can translate a bio line or a name on demand.
18. As a reader on any other site, I want paragraph collection exactly as before, so that the change never affects other sites.
19. As a reader on a lookalike host such as `notx.com` or `x.com.example.org`, I want the normal rules, so that only real X hosts get the X rule.
20. As a maintainer, I want the site list kept in one storage-free module, so that adding a site later is one entry.
21. As a maintainer, I want `docs/behavior.md` to describe the X rule, so that later work keeps it.

## Implementation Decisions

- **Site content module**: a new storage-free module (for example `utils/site-content.ts`) holds the built-in list as data: one entry with hosts `x.com` and `twitter.com` and content selector `[data-testid="tweetText"]`. It exports one function that takes a hostname and returns the content selector for it, or `undefined`. A hostname matches an entry host when it equals it or ends with `.` + that host (so `mobile.x.com` matches; `notx.com` and `x.com.example.org` do not). The list is not part of `Settings`, not stored, and not user-editable.
- **Where it applies**: only in the page run of the page translator (toggle, `always` site rule, and the run's `MutationObserver`). The page translator already receives `hostname` in its deps; it looks up the content selector once per run (or once at creation).
- **Collection on a listed site**: a paragraph is collected only when the paragraph element itself or one of its ancestors matches the content selector. Paragraphs outside it are never registered with the viewport observer, so they are never sent. Paragraph tags, own-text rules, and exclusions are unchanged, so text inside post text that is excluded (for example inline `code`) is still left out.
- **Regions on a listed site**: the `translateRegions` skip is not applied: the content selector decides alone. Post text inside a page-level `aside` with Sidebar off is collected; non-post text inside an enabled region is not.
- **Dynamic content**: added subtrees go through the same content-selector filter as the initial collection.
- **Unlisted sites**: the page run behaves exactly as today, including the `translateRegions` skip.
- **Hover**: unchanged; `paragraphAt` and its rules ignore the site list. Toggling after a hover translation of a non-post paragraph on X keeps that translation and does not re-send it, as today.
- **Docs**: `docs/behavior.md` gains a "Site content" subsection under Page translation: the built-in list, its one site (hostnames, subdomain match, lookalikes excluded), the content selector, that only paragraphs inside it are collected on the toggle, `always`, and dynamic-content paths, that `translateRegions` is ignored there, and that hover is unaffected. Lines that the change makes wrong are updated: Paragraphs ("The whole of `document.body` is walked …") and Page regions (the skip applies on sites not in the built-in list) point to Site content; Dynamic content names the site-content filter; Hover's "Toggling then translates the rest of the page except skipped page-level regions" also notes the site-content rule.

## Testing Decisions

- Good tests drive the page translator through jsdom with the fake `IntersectionObserver` and a `translate` stub, with `hostname` set in its deps, and assert which texts reach the stub.
- Site content module: unit tests for `x.com`, `twitter.com`, `mobile.x.com`, `www.twitter.com` (matched) and `notx.com`, `x.com.example.org`, `example.com`, `twitter.co` (not matched).
- X fixture: markup modelled on X's DOM: an `article` per post with `div`s for display name, `@handle`, a `time` inside a link, view count, engagement counts (`[role="group"]` with buttons and counts), "Show quoted post"-like labels, a reply composer prompt, and `div[data-testid="tweetText"]` with spans, a link, and a hashtag. With `hostname: 'x.com'`, only the post text of the main post, a reply, and a quoted post reaches the stub; none of the name, handle, timestamp, counts, or labels does.
- Hostnames: the same fixture on `twitter.com` and `mobile.x.com` sends only post text; on `notx.com` and `x.com.example.org` it sends what it sends today (including names and counts).
- Regions: on `x.com`, post text inside a page-level `aside` with default settings is sent; with `translateRegions.header: true`, a non-post paragraph inside a page-level `header` is not sent.
- Dynamic content: on `x.com`, an `article` appended after the toggle sends only its post text.
- `always` rule: with `siteRules['x.com'] = 'always'`, the automatic start sends only post text.
- Hover: on `x.com`, holding the modifier over a display-name paragraph sends it.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual check after merge: in real Chrome on an x.com post page with replies, translations appear only under post and reply text; names, handles, date, counts, and buttons appear once and untranslated.

## Out of Scope

- X profile bios, X Articles, Community Notes, link-card titles, trend lists, or other X text outside post text; site lists for other sites; an options UI for sites or selectors; generic heuristics for numbers, dates, handles, buttons, or `time` on other sites; restricting hover to post text (Brief Out of scope).
- Options-page region copy (`translateRegionsHint`, `translateRegionHelp` in `utils/messages.ts`) stays unchanged; it remains accurate on every site outside the built-in list, and the X exception is recorded in `docs/behavior.md`.
- The identical-translation rule; it is its own Spec, `specs/2026-11-09/14-hide-identical-translations.md`.
