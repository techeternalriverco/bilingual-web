# Keep the original layout in translations and translate expanded X posts: report

Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md`
Base: `518006f35b12f245b07f946c5a1aa37b4f89abec`
Head: `a1f9028`
Outcome: done
Version: . 0.4.0

## Steps
- [x] 1 Start
- [x] 2 Cut Specs
- [x] 3 Lint
- [x] 4 Commit
- [x] 5 Ship
- [x] 6 Verify
- [x] 7 Release
- [x] 8 Report
- [ ] 9 Push
- [ ] 10 Close

## Specs

1. specs/2026-11-09/18-keep-line-breaks-in-translations.md — merged 0258a83 (status c8ddef0); 0 fix rounds; baseline smells backlog s-18-02..04; untested: real Chrome/x.com (backlog s-18-01), white-space shorthand edge (backlog s-18-05)
2. specs/2026-11-09/19-translate-expanded-x-posts.md — merged 61bc43c (status e158fd4); 0 fix rounds; baseline smells backlog s-19-02..03; untested: live x.com (backlog s-19-01), empty-text/mid-session settings edges (backlog s-19-04)


## Decisions

- Two Specs by user-facing outcome: 18 line breaks + blank line (every site), 19 Show-more exclusion + X re-translation; 19 depends on 18 for the own-text form (Brief Scope).
- Displayed newline = `<br>` or newline in a text node whose parent's computed white-space is pre/pre-wrap/pre-line/break-spaces (Brief Scope: "a newline the page actually displays").
- Normalisation: collapse non-newline whitespace per line, trim lines, keep every newline, trim leading/trailing empty lines (Brief: same places).
- Translation span gets white-space: pre-line via stylesheet; no <br> inserted (Brief: one block, not interleaved).
- Blank line = margin-top: 1lh on translations whose parent is p/div/blockquote/figcaption, bilingual mode only (Brief Scope: about one line height).
- Identical check collapses newlines too, so line-break-only differences stay "unchanged" (keeps Brief 08 rule intact).
- X re-translation applies to any paragraph the session handled (translated, pending, error, unchanged, skipped), not only translated ones, so a post expanded mid-request still ends with a full translation (Brief Goal); change detection lives in the session so hover-only works (Brief Acceptance 9).
- Lint fixes 1-8 applied: computed white-space read directly (jsdom verified), only for text with \n; 1lh asserted directly; prompt tests in translation-service.test.ts; Translation styles doc ripple; recompute uses per-host exclusion; site-content.test update; at-most-once doc/comment exceptions; generation counter for language-check race.
- Lint decide 9 -> A: re-translate any handled X post text (translated, pending, error, unchanged, skipped) (Brief Goal: translation covers whole expanded post).
- Lint decide 10 -> A: assume X expands tweetText in place; hover-only element-replacement case left to manual Acceptance 14 and backlog (no evidence X replaces the element).
- Release: . 0.3.0 -> 0.4.0 MINOR (users see changed layout and new X behaviour; versioning.md: changes how something they can see behaves); commit a1f9028.

## Acceptance

Checks at 872a25c: `pnpm compile` exit 0; `pnpm test` 555/555; `pnpm check:zip` valid MV3 zip.

1. pass — `<br>` → `\n` (utils/paragraph-collector.ts); translation `white-space: pre-line`; page-translator.test.ts "translation line breaks".
2. pass — pre/pre-wrap/pre-line/break-spaces keep `\n` (paragraph-collector.test.ts); x.com pre-wrap on toggle, always, dynamic, hover, retry (page-translator.test.ts "translation layout on every path").
3. pass — source-formatting newlines collapse to spaces (paragraph-collector.test.ts).
4. pass — prompt keeps line breaks; 4-line source with 2-line reply accepted, one fetch (translation-service.test.ts).
5. pass — `margin-top: 1lh` for p/div/blockquote/figcaption in bilingual (24px at 24px line-height); li/td/th/dt/dd/h1–h6, spinner, error 0px (page-display.test.ts).
6. pass — translation-only 0px, live switch back to 24px (page-display.test.ts).
7. pass — Show more excluded in page run, added content, own text, hover on X; unaffected on example.com (page-translator.test.ts).
8. pass — session MutationObserver removes old output immediately, one request with full text; stale result, debounce and language-check races covered (page-translator.test.ts). No dedicated `always`-rule case; same session path.
9. pass — hover-only on twitter.com re-translates, page stays `original` (page-translator.test.ts).
10. pass — spinner at 300 ms not 299 ms; failure shows error, Retry sends new text (page-translator.test.ts).
11. pass — example.com, notx.com, x.com.example.org send no re-translation (page-translator.test.ts).
12. pass — restore after re-translation leaves expanded host markup unchanged in both modes; later mutations send nothing (page-translator.test.ts).
13. pass — docs/behavior.md Paragraphs, Prompt, Display modes, Site content, Hover, Dynamic content, Insertion and restore, Retry, Viewport gating.
14. manual — on x.com with the built extension: a multi-paragraph post keeps paragraph breaks with a blank line before the translation; "Show more" shows no translation; pressing it replaces the translation with the full expanded post, once via page toggle and once hover-only. Watch: if X replaces the tweetText node, hover-only does not re-translate (backlog s-19-01).

Out of scope findings: none.
