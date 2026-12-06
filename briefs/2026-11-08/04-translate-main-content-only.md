# Translate the main content only by default

## Goal

Translating a page translates what the user came to read and leaves the site's surrounding parts alone: the page header, footer, navigation, and sidebars stay in their original language by default. On the options page the user can turn translation back on for each of those four regions separately.

## Why

Today the whole page body is translated, so menus, site headers, footers, and sidebars get translated too. That clutters the page, makes navigation harder to scan, and spends OpenRouter credit on text the user does not read. Lester wants a translated page to look like the original site with its article translated.

## Scope

- Four page regions are recognised by their HTML element or ARIA role:
  - Header: `<header>` or `role="banner"`.
  - Footer: `<footer>` or `role="contentinfo"`.
  - Navigation: `<nav>` or `role="navigation"`.
  - Sidebar: `<aside>` or `role="complementary"`.
- A region counts only at page level: one inside `<main>`, `role="main"`, or `<article>` is content and is translated as before. An article's own header, a table of contents inside an article, and a note box inside an article are all translated.
- By default, page translation skips every paragraph inside the four page-level regions. This applies to the toggle, an `always` site rule, and content added later.
- The options page offers four switches, one per region, all off by default. Turning one on makes page translation include that region again. Each choice is saved as a setting.
- A changed region switch takes effect from the next page translation (the next toggle or page load). Translations already on the page are left as they are.
- Hover translation ignores these switches: holding the modifier over a paragraph in a header, footer, navigation, or sidebar still translates it.
- `docs/behavior.md` records the region rules and the new settings.

## Out of scope

- Main-content detection by heuristics (Readability-style scoring) or guessing regions from class names or ids. Pages built only from plain `div`s keep translating as today.
- A popup control or per-site setting for regions.
- Applying a region switch to an already translated page at once, or removing translations when a region is turned off.
- Any change to which tags count as paragraphs or to the existing exclusions (`code`, `pre`, `.notranslate`, form fields, and so on).

## Acceptance

1. With default settings, page translation leaves paragraphs inside a page-level `<header>`, `<footer>`, `<nav>`, or `<aside>` untranslated, and translates the rest of the page.
2. The same holds for elements with `role="banner"`, `role="contentinfo"`, `role="navigation"`, and `role="complementary"`.
3. A `<header>`, `<nav>`, or `<aside>` inside `<main>`, `role="main"`, or `<article>` is translated.
4. The options page shows four switches (header, footer, navigation, sidebar), all off by default; each choice is saved and survives reopening the options page.
5. With a region's switch on, the next page translation translates paragraphs inside that region; the other regions stay skipped.
6. Changing a switch while a page is translated does not change that page until it is next translated or reloaded.
7. Content added later inside a skipped page-level region is not translated.
8. Hover translation translates a paragraph inside a skipped region.
9. `docs/behavior.md` describes the region rules and settings, and the existing test suite passes.
10. In a real Chrome with the unpacked build, a news or blog site with a site header, menu, and footer shows only its article translated by default. (manual)
