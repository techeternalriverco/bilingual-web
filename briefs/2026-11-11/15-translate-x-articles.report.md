# Translate X articles: report

Brief: `briefs/2026-11-11/15-translate-x-articles.md`
Base: `c028ca95f4431de508cd67fbeba8e0f3fdc7060f`
Head: `d4686b2`
Outcome: done
Version: . 0.7.0

## Steps

- [x] 1 Start
- [x] 2 Cut Specs
- [x] 3 Lint (2 fix findings applied: block count 20; docs re-translation sentences listed)
- [x] 4 Commit
- [x] 5 Ship
- [x] 6 Verify
- [x] 7 Release
- [x] 8 Report
- [x] 9 Push
- [x] 10 Close

## Specs

- `specs/2026-11-11/23-translate-x-articles.md` (spec commit e2f6359): merged d1337ea (marked ec800f3). Baseline smells: X unit selector string duplicated in site-content.ts and its test; page-translator.test.ts magic indexes/selectors and hard-coded 19; progressive test never settles before final assert; behavior.md Restore sentence dropped expanded-post example. Untested: live Chrome checks (backlog s-23-01).

## Decisions

- Release: . 0.6.1 -> 0.7.0, MINOR: new visible feature (X Articles translated).
- Recorded review baseline smells as backlog s-23-02..05 (d4686b2).

- Captured live article markup via ego-browser (Lester's browser, read-only) from the status URL; fixture committed beside the Spec. Evidence: Brief Acceptance 6 needs a fixture of the read view.
- One Spec, est. 3 Tickets: extend X selector/unitSelector with read-view title and `[data-block]:not(section)`; existing unit machinery covers hover, display, links. Brief Scope "Everything else matches X post behaviour".
- Scope units under `twitterArticleReadView` to keep preview cards out (Brief Out of scope).
- Article blocks join X change re-translation (same selector), matching post behaviour (Brief Scope).

## Acceptance

1. manual: fixture test covers title + 18 blocks as separate units on the status page. Check on https://x.com/dexhorthy/status/2080697380379427275: toggle, scroll to end, every block has its own translation.
2. manual: same test passes for the article page form. Check on https://x.com/dexhorthy/article/2080697380379427275.
3. manual: translation-only test keeps media visible. Check live: originals hidden, translations, cover, images, video visible.
4. manual: hover tests pass (one block, title only, media nothing). Check live with the hover modifier over one block.
5. manual: mention/URL tests pass (href, text, color, both modes, Retry). Check live: @addyosmani link text, destination, color.
6. pass: utils/page-translator.test.ts article tests on utils/testing/x-article.html (identical to Spec fixture); 19 units exactly; media/interface not sent; normal post beside article unchanged; preview title not collected. pnpm compile/test (681)/check:zip pass.
7. pass: docs/behavior.md Site content describes article collection; re-translation sentences updated to X unit text.

No Out of scope findings.
