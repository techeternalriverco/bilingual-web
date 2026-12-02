Status: completed
# 01: Collect post text on the new X markup

**What to build:** On X hosts (`x.com`, `twitter.com`), toggling Translate page (popup, keyboard command, floating button, or an `always` rule) on the new X markup translates every post's text again on the home timeline, profile pages, and single-post pages: main posts, replies, and quoted posts, each as its own paragraph unit, translated once, with mentions and URLs kept as links. Display names, handles, timestamps, counts, buttons (including the "Show more" button inside post text), navigation, and the search box are never sent; in translation-only mode the "Show more" button stays visible. Pages still served in the old `data-testid` markup behave exactly as in 0.7.0. No X selector depends on a class name. `docs/behavior.md` describes the new post units.

Follow the Spec's Implementation Decisions exactly:

- **Site content rule**: the X entry's `selector` and `unitSelector` both gain the new post-text part `article [dir="auto"][lang]`, keeping the 0.7.0 selectors unchanged as the old-markup fallback. (Ticket 02 adds the article parts.)
- **Interface buttons**: `excludedSelector` gains a semantic selector (no class names) for buttons inside new post text; the old `tweet-text-show-more-link` entry stays. `retranslateChangedText` keeps its value.
- **Units**: each match is one paragraph unit with today's X unit rules (descendants are inline, mentions and URLs are link markers, only block-tag and own-text rules are overridden). A quoted post (nested `article`) is its own unit and is never collected twice through a nested match.
- **Fixtures**: copy the new captures verbatim from `specs/2026-12-02/24-translate-new-x.timeline.fixture.html` and `specs/2026-12-02/24-translate-new-x.status.fixture.html` to `utils/testing/x-new-timeline.html` and `utils/testing/x-new-status.html`, exposed through a test helper (for example next to `utils/testing/x-posts.ts`). Keep the existing old-markup fixtures and tests.
- **Docs**: `docs/behavior.md` Site content (new post units by `dir`/`lang` inside `article`, old `data-testid` units kept for old markup, no class-name selectors, the "Show more" button exclusion), Paragraphs (the X unit list), Dynamic content and changed-text re-translation and Hover translation (the X units they name, and the "Show more" sentence), and any other sentence naming `[data-testid="tweetText"]` as the only X post unit.

**Source:** `specs/2026-12-02/24-translate-posts-and-articles-on-the-new-x.md` (User Stories 1–8, 16, 17, 20–23; Implementation Decisions: Live markup, What the live markup shows, Site content rule part 1 and 4, Interface buttons inside post text, Units, Docs; Testing Decisions: Fixtures, New timeline, New single post, Old markup, No class dependence, Restore). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate Posts and Articles on the New X.md` (Acceptance 1, 3, 5).

**Blocked by:** None (can start immediately).

- [x] `utils/site-content.test.ts` expects the new post-text part in `selector` and `unitSelector`, the new button exclusion in `excludedSelector`, and asserts that no selector in the X entry contains a `.` class selector or a `[class` attribute selector.
- [x] New timeline (`x.com` host, through `createPageTranslator`): toggling sends exactly one paragraph per post text, quoted posts included, each from its own element, and nothing else: no display name, handle, timestamp, count, button label, the "Show more" button text inside the first post, or any text from a navigation or search-box shell placed around the articles in the test.
- [x] Translation-only mode on the new timeline: the "Show more" button stays visible.
- [x] New single post: the main post and the reply are each sent exactly once.
- [x] Mentions and URLs in new post text are link markers in the sent text, as for old post text.
- [x] Post text added after the toggle (empty body at toggle, as in the existing added-later tests) is collected once.
- [x] Old markup: every existing X post and X Article test passes unchanged.
- [x] Restore leaves `body.innerHTML` byte-for-byte on both new fixtures.
- [x] `docs/behavior.md` describes the new post units, the old units as fallback, the "Show more" button exclusion, and that no X selector uses class names.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/site-content.test.ts utils/page-translator.test.ts utils/paragraph-collector.test.ts`: rule, no-class, timeline, single-post, translation-only, links, added-later, old-markup, and restore tests pass.
- `cmp specs/2026-12-02/24-translate-new-x.timeline.fixture.html utils/testing/x-new-timeline.html && cmp specs/2026-12-02/24-translate-new-x.status.fixture.html utils/testing/x-new-status.html`: fixtures are verbatim.
- `grep -n 'dir="auto"' docs/behavior.md`: the new post unit is documented.

**Validation results:** Typecheck passed; all 374 targeted tests passed. Both fixture comparisons and the documentation check passed. The timeline tracer failed with no translations before the X selector change, then passed with six.
