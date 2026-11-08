# Pre-translate one screen ahead: report

Brief: `briefs/2026-11-08/05-pre-translate-one-screen-ahead.md`
Base: `89e823906afc252cf60454c6f6b3f558a1fd4458`
Head: `d786ec6`
Outcome: done

## Specs

1. `specs/2026-11-08/09-pre-translate-one-screen-ahead.md` (Acc 1-6): merged, merge ae53ff8 (dev 16a5339), 322 tests, review 0 findings, no smells. Untested (backlog s-09-01): real-Chrome read-ahead. Limit (backlog s-09-02): inner scroll containers get no read-ahead.

## Decisions

- One Spec, one or two Tickets. (to-spec Process step 3)
- Read-ahead via IntersectionObserver `rootMargin: '200px 0px 100% 0px'`: a bottom margin of 100% of the root (viewport) height follows the current viewport height on resize with no extra code; top stays 200px. (Brief Scope 1-3). Lint fix 1: Chromium resolves top/bottom % against root height (intersection_geometry.cc); W3C text says width; Chrome-only extension, so accepted.
- Lint fixes 3-5 applied: constant doc comment, test name, whole docs bullet rewritten. (spec-lint)
- Lint decide 2: articles scrolling in an inner overflow container get no read-ahead; accepted and documented, no scrollMargin added. (Brief Scope "Every other translation rule is unchanged")

## Acceptance

Checks at HEAD: `pnpm compile` ok, `pnpm test` 322/322 (17 files), `pnpm check:zip` valid MV3 zip.

1. pass: `VIEWPORT_ROOT_MARGIN = '200px 0px 100% 0px'` (`utils/page-translator.ts:53`) on the implicit-root observer; a paragraph within one viewport height below intersects the grown root and is requested (trace; test "reads ahead one viewport height below and 200px above").
2. pass: beyond one viewport height it does not intersect and stays observed until scrolling brings it in; only intersecting paragraphs are sent (`page-translator.test.ts:281-294`).
3. pass: top margin stays 200px.
4. pass: unobserve on first intersection plus `texts.has` guard; "sends a paragraph only once when it scrolls out and back in" passes; full suite passes.
5. pass: docs Viewport gating states the read-ahead, resize, cost, and inner-scroll-container limit.
6. manual: in real Chrome, scroll a long article at reading pace; Network shows requests about one screen ahead, nothing far below or more than 200px above; paragraphs rarely arrive with a spinner.

Out of scope: no findings.
