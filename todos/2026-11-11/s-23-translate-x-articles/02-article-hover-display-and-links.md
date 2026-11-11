Status: ready_for_agent
# 02: Article hover, display modes, and links behave like X posts

**What to build:** On a collected X article, the rest of X post behaviour holds without new rules: holding the hover modifier over any part of a body block (including a link inside it) translates only that block, over the title only the title, and over a media section nothing; translation-only mode hides each translated block's original and keeps its translation while image and video sections and the cover image stay visible; @mentions and URLs in article blocks stay verbatim as working links in the original link color; translation styles, inline errors with Retry, and the cache apply as on posts. Add tests that prove this on the article fixture; change code only if a test exposes a gap, and stay within the Spec.

Follow the Spec's Implementation Decisions: Hover, Display (blank-line rule by parent tag: paragraph `div`s, the title `div`, and `blockquote`s get the blank line; `li` and `h2` do not), Links and emoji, Cache. Use the article fixture and page-form helpers from Ticket 01.

**Source:** `specs/2026-11-11/23-translate-x-articles.md` (User Stories 13, 14, 16–21, 24; Implementation Decisions: Hover, Display, Links and emoji, Cache; Testing Decisions: Mentions and links, Hover, Translation-only mode, Restore). Brief: `briefs/2026-11-11/15-translate-x-articles.md` (Acceptance 3, 4, 5, 6).

**Blocked by:** 01: Collect the X article read view.

- [ ] Mentions and links: the `Thanks to @addyosmani, …` block is one paragraph with `<aN>@addyosmani</aN>` link markers in place; its translation contains `@addyosmani` as a link with the original `href` and a computed color equal to the original link's (read from the original, not hardcoded).
- [ ] The URL block (`Part 2 is here: https://x.com/…`) keeps its URL as a link in the translation.
- [ ] Hover: holding the modifier over the `@addyosmani` link sends that block only; over the title sends the title only; over a media section sends nothing.
- [ ] Translation-only mode: a translated block's original text is hidden and its translation visible; the image and video sections and the cover image keep computed `display` other than `none`.
- [ ] Restore after each case leaves `body.innerHTML` byte-for-byte.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts`: article link, hover, translation-only, and restore tests pass.
- `pnpm test`: the full suite passes.
- `pnpm check:zip`: the extension zip builds and passes its check.
- Manual after merge (Brief Acceptance 1–5): on both article URLs in Chrome with the built extension, toggle, scroll to the end, check title and every block type, translation-only mode, hover one block, and the `@addyosmani` link and color. Not claimed by this Ticket's automated validation.
