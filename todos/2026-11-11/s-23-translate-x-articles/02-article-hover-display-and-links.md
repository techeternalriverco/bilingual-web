Status: completed
# 02: Article hover, display modes, and links behave like X posts

**What to build:** On a collected X article, the rest of X post behaviour holds without new rules: holding the hover modifier over any part of a body block (including a link inside it) translates only that block, over the title only the title, and over a media section nothing; translation-only mode hides each translated block's original and keeps its translation while image and video sections and the cover image stay visible; @mentions and URLs in article blocks stay verbatim as working links in the original link color; translation styles, inline errors with Retry, and the cache apply as on posts. Add tests that prove this on the article fixture; change code only if a test exposes a gap, and stay within the Spec.

Follow the Spec's Implementation Decisions: Hover, Display (blank-line rule by parent tag: paragraph `div`s, the title `div`, and `blockquote`s get the blank line; `li` and `h2` do not), Links and emoji, Cache. Use the article fixture and page-form helpers from Ticket 01.

**Source:** `specs/2026-11-11/23-translate-x-articles.md` (User Stories 13, 14, 16–21, 24; Implementation Decisions: Hover, Display, Links and emoji, Cache; Testing Decisions: Mentions and links, Hover, Translation-only mode, Restore). Brief: `briefs/2026-11-11/15-translate-x-articles.md` (Acceptance 3, 4, 5, 6).

**Blocked by:** 01: Collect the X article read view.

- [x] Mentions and links: the `Thanks to @addyosmani, …` block is one paragraph with `<aN>@addyosmani</aN>` link markers in place; its translation contains `@addyosmani` as a link with the original `href` and a computed color equal to the original link's (read from the original, not hardcoded).
- [x] The URL block (`Part 2 is here: https://x.com/…`) keeps its URL as a link in the translation.
- [x] Hover: holding the modifier over the `@addyosmani` link sends that block only; over the title sends the title only; over a media section sends nothing.
- [x] Translation-only mode: a translated block's original text is hidden and its translation visible; the image and video sections and the cover image keep computed `display` other than `none`.
- [x] Restore after each case leaves `body.innerHTML` byte-for-byte.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts`: article link, hover, translation-only, and restore tests pass.
- `pnpm test`: the full suite passes.
- `pnpm check:zip`: the extension zip builds and passes its check.
- Manual after merge (Brief Acceptance 1–5): on both article URLs in Chrome with the built extension, toggle, scroll to the end, check title and every block type, translation-only mode, hover one block, and the `@addyosmani` link and color. Not claimed by this Ticket's automated validation.

## Validation results

- Added article-fixture regression slices through the Spec-approved page-translator seam: mentions and URLs in both display modes, ordinary link click behavior and original computed colors, modifier-hover over a mention/title and over image/video media, translation-only visibility and exact restore, parent-tag blank-line spacing, live grey/dashed styles, inline failure with Retry, and changed title/body-unit re-translation without another viewport entry.
- Each slice was run before moving to the next. Existing behavior passed after Ticket 01's selector change, so no additional production changes were needed. Corrected a test-only state accessor to the public `getState()` method.
- `pnpm compile`: passed (exit 0).
- `pnpm test utils/page-translator.test.ts`: 315 tests passed (exit 0).
- `pnpm test`: 681 tests passed across 22 files (exit 0), including the unchanged cache tests.
- `pnpm check:zip`: passed (exit 0); valid Manifest V3 zip.
- `git diff --check`: passed (exit 0).
- Final automated commands independently executed by the validator; report: `/tmp/x-article-validation-results.md`.
- Manual Chrome acceptance remains after merge, tracked as `2026-11-11-s-23-translate-x-articles-01` in `backlog/backlog.jsonl`. No live browser/model acceptance is claimed.
- Pipeline review follows this Ticket's implementation commit.
