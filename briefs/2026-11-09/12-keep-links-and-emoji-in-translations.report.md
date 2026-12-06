# Keep links and emoji in translations: report

Brief: `briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md`
Base: `fe9ddb4966201ae07fa21e9ecc4b21487012cd84`
Head: `c90f0d9`
Outcome: done
Version: . 0.5.0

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

1. specs/2026-11-09/20-keep-links-and-emoji-in-translations.md — merged 2bcf138 (status d16fd45); 1 fix round (malformed-marker text loss, unsafe link content, truncated domain); baseline smells backlog s-20-02, -03, -04; untested: real Chrome/X (backlog s-20-01), malformed opener in withoutMarkers (backlog s-20-05)

## Decisions

- One Spec (~4 Tickets: markers in collector + prompt, link rendering, emoji, paths/docs); Brief is one user-facing outcome.
- Markers `<aN>…</aN>` for links and `<eN/>` for emoji, numbered per paragraph; verbatim link text restored from the original regardless of the reply (Brief Scope: kept exactly; Why: model rewrote @AnushElangovan).
- Verbatim = @/#/＃/$ handle, URL-like text (scheme, www., domain.tld, X truncated), or text equal to href.
- Emoji = img alt matching /^\p{RGI_Emoji}+$/v; copy is a shallow img clone minus id.
- Link copy = new `a` with only href/target/rel/class (Brief Scope); href only for http/https/mailto, else plain text (safety; ordinary navigation per Brief).
- Translation built with DOM APIs only, never innerHTML (reply text is untrusted).
- Imperfect replies: first intact use wins; repeats/unknown/unpaired/malformed → inner text as plain, marker syntax dropped (Brief Scope).
- Language check and identical check use marker-free text; X change detection keeps comparing marked text.
- Lint fixes applied: page run/change detection pass whole Paragraph; plainText only for language check; batch limit counts marked text (+docs); existing test assertions listed; emoji visibility in translation-only tested; href equality uses attribute or resolved href.
- Lint decide 3 -> (a): collection still requires non-empty text without markers/emoji (no new requests for emoji-only paragraphs; Brief has no ask to collect them).
- Lint decide 7 -> (b): emoji regex adds Extended_Pictographic so bare ❤ counts (Brief Goal: emoji appear in translation).
- Lint decide 8 -> (a): paragraphs without items insert reply as plain text, no parsing (keeps today's behaviour).
- Lint decide 10 -> (a): verbatim link content is deep clone of original children minus ids (Brief Goal: looks like the original; reads exactly).
- Release: . 0.4.0 -> 0.5.0 MINOR (translations now show links and emoji: different result from the same action); commit c90f0d9.

## Acceptance

Checks at HEAD: `pnpm compile` clean; `pnpm test` 605/605; `pnpm check:zip` valid MV3 zip.

1. pass — @AnushElangovan link keeps exact text despite model rewrite; only href/target/rel/class copied (page-translator.test.ts).
2. pass — #AI, ＃台灣, $AMD, https/www/domain/truncated URLs, label equal to href kept verbatim and linked.
3. pass — "read the full report" translated, href kept.
4. pass — reversed link order in reply follows reply, each href correct.
5. pass — emoji img copied (src, alt) at reply position, also inside links; alt="Avatar" not copied.
6. pass — dropped, repeated, unknown, unpaired, mangled, nested, malformed, truncated markers: no error, one request.
7. pass — toggle, always, added content, hover, Retry, X expansion.
8. pass — translation-only: translated link/img visible, click not prevented, original hidden.
9. pass — unchanged reply with markers inserts nothing.
10. pass — restore byte-for-byte in both modes.
11. pass — docs/behavior.md Paragraphs, Insertion and restore, Display modes, Prompt, Cache.
12. manual — on x.com, the DHH post shows @AnushElangovan as a blue link opening the profile; a post with emoji shows the same emoji images in its translation.

Out of scope findings: none. Beyond the Brief but within it: only http/https/mailto hrefs become links; ids stripped from copies.
