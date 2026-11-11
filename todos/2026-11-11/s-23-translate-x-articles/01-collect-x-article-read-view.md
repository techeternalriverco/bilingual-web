Status: completed
# 01: Collect the X article read view

**What to build:** On X hosts, toggling translation (popup, keyboard command, floating button, or an `always` rule) on an X article, opened either at `x.com/<user>/status/<id>` or `x.com/<user>/article/<id>`, translates the article title and every body block (paragraph, heading, ordered and unordered list item, blockquote), each as its own paragraph unit with its translation as the last child of its own block, progressively as blocks reach the viewport. Media sections, the cover image, the action group (counts and button labels), and the author/handle/timestamp outside the read view are never collected. Timeline article preview cards (a title outside any read view) are not collected. Normal X posts on the same page are collected exactly as before. `docs/behavior.md` describes article collection on X.

Follow the Spec's Implementation Decisions exactly:

- **Site content rules**: the X entry's `selector` and `unitSelector` both become the list `[data-testid="tweetText"], [data-testid="twitterArticleReadView"] [data-testid="twitter-article-title"], [data-testid="twitterArticleReadView"] [data-testid="longformRichTextComponent"] [data-block="true"]:not(section)`. `excludedSelector` and `retranslateChangedText` are unchanged. No other code path gets a new rule.
- **Fixture**: add the captured read view verbatim from `specs/2026-11-11/23-translate-x-articles.fixture.html` to the X test fixtures (for example `utils/testing/x-article.ts`), with helpers that wrap it as the status page (inside `article[data-testid="tweet"]` with a user-name and timestamp element outside the read view) and as the article page (read view alone).
- **Docs**: update `docs/behavior.md` as listed in the Spec's Docs decision: Site content, Paragraphs, Display modes, Hover translation, and every sentence that limits X re-translation to post text (Viewport gating, Dynamic content, the change-detection definition, Insertion and restore, Retry, Hover translation), rewritten to "changed X unit text (post text or article blocks)".

**Source:** `specs/2026-11-11/23-translate-x-articles.md` (User Stories 1–12, 15, 22, 23, 25, 26; Implementation Decisions: Live markup, Site content rules, Collection, Progressive translation and content added later, Re-translation, Docs; Testing Decisions: Fixture, Collection both page forms, Insertion, Progressive, Posts unchanged, Preview card, Content added later, site-content test). Brief: `briefs/2026-11-11/15-translate-x-articles.md` (Acceptance 1, 2, 6, 7).

**Blocked by:** None (can start immediately).

- [x] `utils/site-content.test.ts` expects the extended `selector` and `unitSelector` on X hosts.
- [x] Status page form: toggling sends exactly one paragraph each for the title (`Why Software Factories Fail`), every body `div` block, the `h2` (`i guess we doin loops now`), each `ol` and `ul` item, and the blockquote; nothing from the cover image, media sections, the action group, or the author and timestamp outside the read view.
- [x] Article page form: the same collection holds.
- [x] Insertion: each translation is the last child of its own block (the `li`, the `h2`, the `blockquote`, the paragraph `div`, the title `div`).
- [x] Progressive: only blocks reported intersecting are sent.
- [x] Posts unchanged: a normal post (`anushPost`) next to the article is still sent as one paragraph exactly as before; existing X post tests pass unchanged.
- [x] Preview card: a `[data-testid="twitter-article-title"]` outside any read view is not collected.
- [x] Content added later: inserting the read view after the toggle collects the article.
- [x] Restore leaves `body.innerHTML` byte-for-byte.
- [x] `docs/behavior.md` describes article collection on X and no longer limits X re-translation to post text.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/site-content.test.ts utils/page-translator.test.ts utils/paragraph-collector.test.ts`: selector, collection (both page forms), insertion, progressive, posts-unchanged, preview-card, added-content, and restore tests pass.
- `pnpm test`: the full suite passes.
- `pnpm check:zip`: the extension zip builds and passes its check.
- `grep -n "twitterArticleReadView\|article" docs/behavior.md`: article collection on X is documented (Brief Acceptance 7).
- `! grep -n "except changed post text on X\|changes outside post text are not re-translated" docs/behavior.md`: exits 0; the post-text-only re-translation sentences are rewritten.

## Validation results

- TDD: both page-form collection tests initially failed (0 translations instead of 19); extending only the X content selectors made collection pass. Corrected one expected fixture sentence to match the captured text exactly.
- `pnpm compile`: passed.
- `pnpm test utils/site-content.test.ts utils/page-translator.test.ts utils/paragraph-collector.test.ts`: 360 tests passed across 3 files.
- `pnpm test`: 670 tests passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Both documented grep checks: passed.
- `cmp specs/2026-11-11/23-translate-x-articles.fixture.html utils/testing/x-article.html`: identical fixture bytes.
- The collection, progressive, adjacent-post, preview-card, late-content, always-rule, insertion, and exact-restore cases pass through the public page-translator seam specified in the Spec.
- Pipeline review is delegated to the Review stage after both Tickets; live Chrome acceptance remains explicitly scheduled after merge.
