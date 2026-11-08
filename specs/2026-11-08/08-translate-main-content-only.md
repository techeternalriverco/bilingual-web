Status: ready_for_planning
# Translate the main content only

Brief: `briefs/2026-11-08/04-translate-main-content-only.md`

## Problem Statement

Page translation translates the whole body, so site headers, menus, footers, and sidebars get translated too. That clutters the page, makes navigation harder to scan, and spends OpenRouter credit on text Lester does not read. He wants a translated page to look like the original site with only its content translated.

## Solution

Page translation skips four page-level regions by default: header, footer, navigation, and sidebar, recognised by their HTML element or ARIA role. A region inside `<main>`, `role="main"`, or `<article>` is content and is still translated. The options page offers one switch per region, all off by default; turning one on makes the next page translation include it. Hover translation ignores the switches and still translates any paragraph under the pointer.

## User Stories

1. As a reader, I want the site's page header left in its original language, so that the page still looks like the site.
2. As a reader, I want the site footer left untranslated, so that I don't pay for boilerplate.
3. As a reader, I want navigation menus left untranslated, so that I can scan them as the site designed them.
4. As a reader, I want sidebars left untranslated, so that only what I read costs credit.
5. As a reader, I want ARIA landmarks (`banner`, `contentinfo`, `navigation`, `complementary`) treated like their HTML elements, so that sites built with roles behave the same.
6. As a reader, I want an article's own header, an in-article table of contents, and an in-article note box translated, so that nothing in the content is skipped.
7. As a reader, I want regions inside `<main>` or `role="main"` translated, so that content in the main area is never lost.
8. As a reader, I want the skip to apply to the toggle, an `always` site rule, and content added later, so that every page translation path agrees.
9. As a reader, I want four switches on the options page, one per region, so that I can translate a region I do care about.
10. As a reader, I want all four switches off by default, so that main-content-only is what I get without setup.
11. As a reader, I want my switch choices saved, so that they survive reopening the options page and restarts.
12. As a reader, I want a switch change to apply from the next toggle or page load, so that pages already translated don't change under me.
13. As a reader, I want hover translation to work inside skipped regions, so that I can still translate one menu item or sidebar note on demand.
14. As a reader of a page built only from plain `div`s, I want translation to work as today, so that the change never makes a page worse.
15. As a maintainer, I want `docs/behavior.md` to describe the region rules and settings, so that later work keeps them.

## Implementation Decisions

- **Regions**: a storage-free definition of four regions and their selectors:
  - `header`: `header, [role="banner"]`
  - `footer`: `footer, [role="contentinfo"]`
  - `navigation`: `nav, [role="navigation"]`
  - `sidebar`: `aside, [role="complementary"]`
  - Content containers: `main, [role="main"], article`.
- **Page level**: an element matching a region selector is a page-level region when it has no ancestor matching a content container selector. A region inside a content container is content. A paragraph is in a skipped region when its self-or-ancestor chain contains any page-level region whose switch is off. With nested regions (a `nav` inside a page-level `header`, a `nav` inside an `aside`), every enclosing region's switch must be on for the paragraph to be translated; turning on only Navigation leaves a menu inside a page-level header untranslated.
- **Settings**: `translateRegions: { header: boolean; footer: boolean; navigation: boolean; sidebar: boolean }`, default all `false`, added to the storage-free settings values and therefore to `PageSettings` (no API key involved). `withDefaults` in the storage settings module deep-merges `translateRegions` with `DEFAULT_SETTINGS.translateRegions`, so `getSettings`, `watchSettings`, and `toPageSettings` always yield all four booleans even from a partial stored object. A new `saveTranslateRegion(region, include)` helper merges one key into the stored `translateRegions` inside the serialized read-modify-write (like `saveSiteRule`), so two quick checkbox changes both survive; the options page calls it per checkbox.
- **Validation**: `isPageSettings` in the messaging module requires `translateRegions` to be an object with four boolean fields; a reply or push without it is rejected like any other invalid `PageSettings`.
- **Where the skip happens**: only in the page run (toggle, `always` rule, and its dynamic-content observer). The page run reads `translateRegions` once when it starts and keeps that snapshot for its whole life, so changing a switch affects only the next run. Paragraphs in skipped regions are never registered with the viewport observer, so they are never sent.
- **Text of outer paragraphs**: a region element that is not a block tag (`header`, `footer`, `nav`, `aside`, or a role on an inline element) would otherwise add its text to an outer paragraph's own text. During a page run an outer paragraph's own text leaves out the text inside a skipped region, the same way it leaves out excluded content. A region on a block tag (for example `div[role="navigation"]`) is a paragraph itself and is skipped by the page-level rule; its text is already left out of its parent as a nested block. The block tag list and the exclusion list are unchanged, and hover collection is unchanged.
- **Hover**: unchanged; it resolves the paragraph under the pointer by the existing rules and ignores `translateRegions`. A hover-translated paragraph in a skipped region stays translated when the page is toggled and is removed by restore as today.
- **Options page**: a group of four checkboxes. "Page regions" is only its name in docs and code; the only visible heading is "Translate these page regions too". English copy in the messages module, following the `hoverModifierNames` `satisfies Record<…>` pattern (keys such as `translateRegionsLabel`, `translateRegionNames`, `translateRegionsHint`): labels "Header", "Footer", "Navigation", "Sidebar", and a hint "Off by default: page translation skips the site's header, footer, menus, and sidebars. Hover translation always works." Each change saves at once, like the hover settings.
- **Docs**: `docs/behavior.md` gains a "Page regions" section (selectors, page-level rule, nested regions, default skip, the three paths it applies to, snapshot at run start, hover exception, outer-paragraph text rule) and lists `translateRegions` under Settings with its default. Lines that the change makes wrong are rewritten:
  - Paragraphs: "The whole of `document.body` is considered; there is no main-content detection." becomes "The whole of `document.body` is walked; page-level regions are skipped during a page run (see Page regions)."
  - Dynamic content: added subtrees go through the same paragraph rules and the region skip of the run's snapshot.
  - Hover: the paragraph is found by the tag list, own text, and exclusions, ignoring page regions.
  - Hover: toggling translates the rest of the page except skipped regions.
  - Settings access: `translateRegions` is pushed live but takes effect at the next page run, like site rules.

## Testing Decisions

- Good tests drive the page translator through jsdom with the fake `IntersectionObserver` and a `translate` stub, and assert which texts reach the stub.
- Region skip: a fixture page with page-level `header`, `footer`, `nav`, `aside` and their four ARIA-role equivalents plus a main article: only article text is sent with default settings.
- Content containers: `header`, `nav`, `aside` inside `main`, `[role="main"]`, and `article` are sent.
- Switches: with `translateRegions.navigation: true`, nav paragraphs are sent and the other three regions are not; same for each region.
- Snapshot: changing `translateRegions` through the page-settings watcher while the page is translated changes nothing; the next toggle uses the new value. Appended content inside a skipped page-level region is not sent.
- Paths: an `always` site rule on load skips regions the same way.
- Outer paragraph text: a `div` with its own text and a page-level `header` holding inline text sends only the div's own text.
- Hover: holding the modifier over a paragraph inside a skipped region sends it.
- Block-tag region: a `div[role="navigation"]` with its own text is not sent by default.
- Nested regions: with only `navigation` on, a `nav` inside a page-level `header` is not sent; with `header` and `navigation` on, it is.
- Settings: a partial stored `translateRegions` reads back as all four booleans; two back-to-back `saveTranslateRegion` calls both persist.
- Messaging: `isPageSettings` rejects a reply whose `translateRegions` is missing or has a non-boolean field (add to the invalid-reply cases); the full-settings push test includes `translateRegions`.
- Plain-div page: a page with no regions sends the same paragraphs as before.
- Settings and options: defaults are all false; checkboxes save `translateRegions` and show saved values after reopening the options page.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual checks after merge: in real Chrome, a news or blog site with a site header, menu, and footer shows only its article translated by default; turning on "Navigation" and re-toggling translates the menu.

## Out of Scope

- Heuristic main-content detection, guessing regions from class names or ids, popup or per-site region controls, applying a switch to an already translated page, and any change to paragraph tags or existing exclusions (Brief Out of scope).
