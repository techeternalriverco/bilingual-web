Status: completed
# 02: Page translation skips page-level header, footer, navigation, and sidebar unless switched on

**What to build:** Page translation (the toggle, an `always` site rule on load, and its dynamic-content observer) leaves paragraphs inside a page-level header, footer, navigation, or sidebar untranslated, and translates the rest of the page as today. A region inside `<main>`, `role="main"`, or `<article>` is content and is translated. A region whose `translateRegions` switch is on is translated again from the next page run. Hover translation still translates any paragraph under the pointer, inside a skipped region or not. Pages built only from plain `div`s translate exactly as before.

Follow the Spec's Implementation Decisions exactly:

- **Regions:** a storage-free definition of four regions and their selectors: `header`: `header, [role="banner"]`; `footer`: `footer, [role="contentinfo"]`; `navigation`: `nav, [role="navigation"]`; `sidebar`: `aside, [role="complementary"]`. Content containers: `main, [role="main"], article`.
- **Page level:** an element matching a region selector is a page-level region when it has no ancestor matching a content container selector. A paragraph is in a skipped region when its self-or-ancestor chain contains any page-level region whose switch is off. With nested regions every enclosing region's switch must be on: with only Navigation on, a `nav` inside a page-level `header` stays untranslated.
- **Where the skip happens:** only in the page run. The run reads `translateRegions` once when it starts and keeps that snapshot for its whole life; a switch change affects only the next run. Paragraphs in skipped regions are never registered with the viewport observer, so they are never sent. Already-inserted translations are left as they are.
- **Text of outer paragraphs:** during a page run an outer paragraph's own text leaves out the text inside a skipped region (a non-block region element such as `header` or an inline element with a role), the same way it leaves out excluded content. A region on a block tag (for example `div[role="navigation"]`) is a paragraph itself and is skipped by the page-level rule. The block tag list, the exclusion list, and hover collection are unchanged.
- **Hover:** unchanged; ignores `translateRegions`. A hover-translated paragraph in a skipped region stays translated when the page is toggled and is removed by restore as today.
- **Docs:** `docs/behavior.md` gains a "Page regions" section (selectors, page-level rule, nested regions, default skip, the three paths it applies to, snapshot at run start, hover exception, outer-paragraph text rule), and rewrites the lines the Spec lists: Paragraphs ("The whole of `document.body` is walked; page-level regions are skipped during a page run (see Page regions)."), Dynamic content (same paragraph rules and the run's region snapshot), Hover (paragraph found by tag list, own text, and exclusions, ignoring page regions; toggling translates the rest of the page except skipped regions).

**Source:** `specs/2026-11-08/08-translate-main-content-only.md` (User Stories 1–8, 12–15; Implementation Decisions: Regions, Page level, Where the skip happens, Text of outer paragraphs, Hover, Docs; Testing Decisions except Settings, Messaging, and options). Brief: `briefs/2026-11-08/04-translate-main-content-only.md` (Acceptance 1–3, 5–9; 10 is manual).

**Blocked by:** 01 (The options page offers four page-region switches, saved as `translateRegions`).

- [x] Fixture page with page-level `header`, `footer`, `nav`, `aside`, their four ARIA-role equivalents, and a main article: with default settings only article text reaches the `translate` stub.
- [x] `header`, `nav`, and `aside` inside `main`, `[role="main"]`, and `article` are sent.
- [x] For each region, with only that switch on, its paragraphs are sent and the other three regions are not.
- [x] Nested regions: with only `navigation` on, a `nav` inside a page-level `header` is not sent; with `header` and `navigation` on, it is.
- [x] Snapshot: changing `translateRegions` through the page-settings watcher while the page is translated sends nothing new and removes nothing; the next toggle uses the new value.
- [x] Content appended later inside a skipped page-level region is not sent.
- [x] An `always` site rule on load skips regions the same way as the toggle.
- [x] A `div` with its own text and a page-level `header` holding inline text sends only the div's own text; a `div[role="navigation"]` with its own text is not sent by default.
- [x] Holding the hover modifier over a paragraph inside a skipped region sends it.
- [x] A plain-div page with no regions sends the same paragraphs as before.
- [x] `docs/behavior.md` has a "Page regions" section and the rewritten Paragraphs, Dynamic content, and Hover lines.

**Validation results:** `pnpm compile`, `pnpm test` (322 tests in 17 files), the behavior-doc grep, and `pnpm check:zip` all passed. The independent validator also passed compile, the full suite before the final collector regression (321 tests), and ZIP validation. TDD seams follow the Spec: page translator with jsdom/fake viewport and translation stub, plus paragraph collection. The default-region and outer-paragraph tests failed before their implementation and passed afterward. Real Chrome validation is deferred until after merge and tracked as backlog `2026-11-08-s-08-translate-main-conten-01`.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — new page-translator (jsdom, fake `IntersectionObserver`, `translate` stub) and paragraph-collector tests for each criterion above pass, plus all existing tests.
- `grep -q 'Page regions' docs/behavior.md && ! grep -q 'there is no main-content detection' docs/behavior.md` — behavior doc records the rules and drops the stale line.
- `pnpm check:zip` — the extension still builds and zips.
- Manual, after merge: in real Chrome with the unpacked build, a news or blog site with a site header, menu, and footer shows only its article translated by default; turning on "Navigation" and re-toggling translates the menu.
