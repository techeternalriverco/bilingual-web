# Translate the main content only by default: report

Brief: `briefs/2026-11-08/04-translate-main-content-only.md`
Base: `b143299196f45ef085357ce259b4d278f6c7c072`
Head: `614ac3e`
Outcome: done

## Specs

1. `specs/2026-11-08/08-translate-main-content-only.md` (Acc 1-10): merged, merge a698cd8 (dev d7d8b18), 322 tests, review round 0 clean. Smells (backlog s-08-02..05): duplicated regions defaults merge, duplicated plain-object check, repeated skip predicate type, no named TranslateRegions type. Untested (backlog s-08-01): real-Chrome check. Docs smell (missing 'See Page regions.') fixed on dev.

## Decisions

- One Spec: about 3 Tickets. (to-spec Process step 3)
- This Brief deliberately reverses Brief 01's "no main-content detection" Out of scope with explicit region rules; Brief 04 is the newer confirmed requirement, and heuristics stay out. (Brief 04 Scope, Out of scope)
- Setting shape: one `translateRegions` object with four booleans, all false by default, saved whole by the options page. (Brief Scope: "Each choice is saved as a setting")
- The page run snapshots the region switches when it starts and uses that snapshot for its whole life, dynamic content included, so a changed switch only applies from the next toggle or load. (Brief Scope; Acc 6)
- Region elements are not block tags, so an outer `div` paragraph's own text could include a skipped region's inline text. During page translation a skipped region's text is left out of outer paragraphs' text, like excluded content. The block tag list and exclusion list stay unchanged; hover is unaffected. (Brief Acc 1 "leaves paragraphs inside ... untranslated"; Out of scope "no change to which tags count as paragraphs")
- Lint fixes 1-7 applied: rewrite old whole-page and related docs lines; `isPageSettings` validates `translateRegions`; `saveTranslateRegion` merges per key inside the serialized save; `withDefaults` deep-merges regions; ARIA-on-div regions covered; visible copy pinned. (spec-lint; docs/behavior.md:28,85,118,190,193; utils/messaging.ts:57-71; utils/settings.ts:9-11,33-38)
- Lint decide 8: nested regions need every enclosing page-level region switched on (any-off skips). Simpler and keeps site parts original unless fully opted in. (Brief Goal)

## Acceptance

Checks at 614ac3e: `pnpm compile` ok, `pnpm test` 322/322 (17 files), `pnpm check:zip` valid MV3 zip.

1. pass: `isInSkippedPageRegion` (`utils/page-regions.ts`) filters collection in the page run (`utils/page-translator.ts:315`); fixture with header/footer/nav/aside sends only the article (`page-translator.test.ts:243`).
2. pass: ARIA `banner`, `contentinfo`, `navigation`, `complementary` in `REGION_SELECTORS`; same tests.
3. pass: regions inside `main`, `[role="main"]`, `article` are content; all eight fixture paragraphs sent (`:116`).
4. pass: `RegionSettings.tsx` four checkboxes, default off, saved via `saveTranslateRegion`, persist after remount; partial and concurrent saves covered (`settings.test.ts:21,87`).
5. pass: one switch on translates only that region (`:133`); nested regions need every enclosing switch (`:154`).
6. pass: page run snapshots `translateRegions` at start (`:465`); switch change mid-run changes nothing until re-toggle (`:166`).
7. pass: MutationObserver path passes the same skip (`:322`); appended content in skipped regions not sent (`:166`, `:193`).
8. pass: hover uses `paragraphAt` without skip (`:370`); hover translates in all eight region kinds (`:206`).
9. pass: "Page regions" section and setting row added; old whole-page line rewritten (line 119); no contradicting line found.
10. manual: in real Chrome, a news or blog article page with default settings: Alt+A translates only the article; header, menu, footer, sidebar stay original.

Out of scope: no findings.
