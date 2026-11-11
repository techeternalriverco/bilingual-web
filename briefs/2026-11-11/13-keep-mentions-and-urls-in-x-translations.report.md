# Keep mentions and URLs in X translations: report

Brief: `briefs/2026-11-11/13-keep-mentions-and-urls-in-x-translations.md`
Base: `d126b6e64daabae7cf0a06ca9a69b1646f33cd32`
Head: `a8240f6`
Outcome: done
Version: . 0.6.0

## Steps
- [x] 1 Start
- [x] 2 Cut Specs
- [x] 3 Lint
- [x] 4 Commit
- [x] 5 Ship
- [x] 6 Verify
- [x] 7 Release
- [x] 8 Report
- [x] 9 Push
- [x] 10 Close

## Specs

1. specs/2026-11-11/21-keep-mentions-and-urls-in-x-translations.md — merged 4bf8b4b (status 72490d9); 1 fix round (unclosed repeats, mismatched ids); baseline smells backlog s-21-02..06; untested: live x.com + missing-URL root cause (backlog s-21-01)

## Decisions

- One Spec (~3-4 Tickets: X unit paragraph, verbatim recovery, fixtures/paths/docs).
- X post text `[data-testid="tweetText"]` is the paragraph unit; nested block tags inside it are inline; other sites unchanged (Brief Scope, Out of scope).
- Hover and X change detection target the enclosing unit (Brief Acceptance 9; consistent paragraph).
- Translation-only hides a unit's nested block children via an extension-owned unit attribute + stylesheet rule (otherwise the mention div stays visible since BLOCK_SELECTOR children are exempt).
- Recovery matches the link's normalised own text as sent (e.g. `https://arewearmyet.com` incl. aria-hidden prefix); first occurrence outside restored links, else append " "+link; only safe hrefs.
- Repeated marker of a restored verbatim link drops its inner content so it appears once (Brief Acceptance 6).
- Missing-URL root cause needs live x.com + Lester's API key (credentials outside the repo) → manual check after push, instructions in Spec; recovery rule covers the URL regardless (Brief Scope).
- Lint confirmed in jsdom: current collector splits the mention div into its own paragraph (Brief diagnosis holds).
- Lint fixes 1-4: existing X nested-paragraph tests rewritten; docs list adds Hover, Cache, two sentences; named `unitSelector` and `data-bilingual-web-unit`; recovery text stored on the link item.
- Lint decide 5 -> (b): garbled marker text dropped when the same verbatim link was restored elsewhere (Brief Goal: never twice).
- Lint decide 6 -> (b): added node inside a unit registers the enclosing unit (Brief Goal: reliable on live X).
- Lint decide 7 -> (a): exact text only; shortened URL text gets append (Brief Scope "exact text"; smarter placement Out of scope).
- Release: . 0.5.0 -> 0.6.0 MINOR (fixes X mentions and adds lost-link recovery, a different result from the same action; versioning.md: adds and fixes = MINOR); commit a8240f6.
- Missing-URL root cause (Brief Scope) not confirmed: needs live x.com with Lester's API key (credentials outside the repo); left as manual Acceptance 11 with exact steps; recovery rule shows the URL regardless.

## Acceptance

Checks at HEAD: `pnpm compile` exit 0; `pnpm test` 654/654; `pnpm check:zip` valid MV3 zip.

1. pass — live @AnushElangovan fixture (utils/testing/x-posts.ts) sends one paragraph with `AMD 495 that <a1>@AnushElangovan</a1> gave me`; no mention paragraph.
2. pass — live @ASUS fixture sends one paragraph with `<a1>@ASUS</a1>` and `<a2>https://arewearmyet.com</a2>` in place.
3. pass — kept markers restore links with original href/target/rel/class and exact children.
4. pass — dropped marker, kept text: text becomes the link in place, exactly one link.
5. pass — marker and text dropped: link appended after a space with original attributes and children.
6. pass — garbled, repeated, unclosed, garbled-next-to-intact: exactly one link.
7. pass — ordinary link or emoji with lost marker is not appended.
8. pass — restore byte-for-byte on X fixtures; unchanged reply inserts nothing; unit attribute removed.
9. pass — X expansion re-translation keeps and recovers mentions and URLs.
10. pass — docs/behavior.md Paragraphs, Site content, Display modes, Hover, Insertion and restore.
11. manual — confirm on live x.com why the URL went missing in 0.5.0: Chrome DevTools → extension service worker → Network, inspect the OpenRouter request/reply for the @ASUS post, note whether the reply dropped `<a2>…</a2>`; record the cause (backlog s-21-01).
12. manual — on live x.com, both posts show @AnushElangovan, @ASUS, arewearmyet.com as blue links opening /AnushElangovan, /ASUS, https://t.co/YQV5XbUj1f.

Out of scope findings: none. Note: a reply keeping only `arewearmyet.com` (no scheme) gets the link appended, so the address reads twice (once plain, once link); within Brief's exact-text rule, tracked as backlog s-21-06.
