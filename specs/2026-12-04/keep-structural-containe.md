Status: ready_for_planning
# Keep structural containers visible when translating

Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Keep Structural Containers Visible When Translating.md`

## Problem Statement

Pages that lay out their content as cards built from structural containers, such as the GeFeiSites admin onboarding page at `https://gefeisites.lester-account.workers.dev/admin/start`, break when translated. An element that is not on the fixed paragraph tag list counts as inline content of its nearest listed ancestor, so the text of a `details`, its `summary`, a `figure`, or a `section` nested inside a `div` or `li` that has its own text is merged into that ancestor's source text. In translation-only mode the ancestor then hides the whole container as part of its original: all seven step cards on the onboarding page collapse into one line of text and the Cloudflare mock figures disappear.

## Solution

Structural containers are paragraph boundaries. Text inside a `details`, `summary`, `figure`, `section`, `article`, list, or table is collected as its own paragraph or paragraphs and is never merged into the source text of an enclosing paragraph. In translation-only mode, a translated paragraph hides only its own original text and inline content; a nested structural container, and everything inside it, stays visible and shows its own translations.

## User Stories

1. As a reader of a page with collapsible cards, I want an outer element's text, each card's `summary` text, and each card's body text translated as separate paragraphs, so that each part of the card is translated on its own.
2. As a reader of a page whose list items contain figures, I want a list item's own text translated without the figure's text mixed into it, and the figure's own text translated as its own paragraph, so that each translation covers only its own text.
3. As a reader in translation-only mode, I want a `details`, `figure`, `section`, or other structural container nested inside a translated paragraph to stay displayed with its own translations, so that the page's cards and figures do not disappear.
4. As a reader in bilingual mode, I want each card's `summary` to show its own translation right under its own text, so that the card headings stay readable.
5. As a reader, I want restore to bring such a page back exactly as it was, in either display mode, so that translating never damages the page.

## Implementation Decisions

- The fixed paragraph tag list gains the structural containers `details`, `summary`, `figure`, `section`, `article`, `ul`, `ol`, `dl`, `table`, and `caption`. The list stays fixed; nothing is computed from CSS `display`. The full list becomes `p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, td, th, figcaption, div, details, summary, figure, section, article, ul, ol, dl, table, caption`.
- A listed element is a paragraph when its own text is non-empty, by the existing own-text rule: nested listed elements contribute only a separating space to an enclosing paragraph's own text. So for `<div>Progress<details><summary>Step 1</summary><div>Body</div></details></div>` the paragraphs are `Progress`, `Step 1`, and `Body`; for `<li>Click:<figure><span>dash.example.com</span><div>Mock</div></figure></li>` the paragraphs are `Click:`, `dash.example.com` (the `figure`'s own text), and `Mock`.
- Page collection, content added later, and hover targeting (the nearest listed ancestor of the hovered element) follow the same tag list.
- Insertion is unchanged: a paragraph's translation is still appended as its last child, so an outer paragraph's translation (such as `Progress` or `Click:` above) appears after all its nested listed elements.
- X units are unchanged: inside a post-text or article-block unit every nested element, structural containers included, stays inline content of the unit, and X units keep hiding their whole original in translation-only mode.
- Page-region skipping is unchanged: `article` stays a content landmark and a region's switches decide what is skipped exactly as today.
- In translation-only mode, a translated paragraph hides only its own original text and inline content. An element of the paragraph that is itself on the list stays displayed, as does any inline element of the paragraph that contains a listed element (such as a `span` wrapping a `figure`); the listed element and everything inside it stay displayed. Original text that sits outside every listed element is still hidden, so no original text of the translated paragraph shows next to its translation. This applies to every element on the list, old and new, and changes nothing inside X units.
- Bilingual spacing: a translation under `details`, `figure`, `section`, or `article` starts one blank line below the original, as under `div`; a translation under `summary`, `ul`, `ol`, `dl`, `table`, or `caption` keeps tight spacing, as under `li`.
- Restore leaves `body.innerHTML` byte-for-byte as it was before translating, in either display mode, including for the two examples above. Any extension-owned wrapper used to hide original text is removed by restore and by switching to bilingual, like the existing original-text wrappers.
- `docs/behavior.md` Paragraphs, Hover translation, Display modes, Insertion and restore, and Page regions sections are updated in the same change to state: the new tag list; that structural containers are never merged into an enclosing paragraph; the bilingual spacing above; that translation-only mode never hides a nested listed element or its content, and keeps visible an inline element that wraps a listed element while hiding its original text; any new extension-owned wrapper or hiding rule this needs (Display modes Rendering, and the list of host marks in Insertion and restore); and the Page regions line about paragraph tags reworded so it no longer says the tags do not change.

## Testing Decisions

- Test external behaviour: which paragraphs are collected and with what source text, what is displayed in each mode, and what `body.innerHTML` is after restore. Do not test how selectors are built.
- Cover Brief Acceptance 1 to 4 with the exact markup it gives, plus an inline wrapper around a `figure` in translation-only mode and hover over a `summary`.
- The existing X and page-region tests must pass unchanged (Brief Acceptance 5); do not edit them.
- Prior art: the existing tests of nested block paragraphs, translation-only hiding, and byte-for-byte restore.
- Manual check after merge: in real Chrome, open `https://gefeisites.lester-account.workers.dev/admin/start`, translate in translation-only mode, and confirm all seven step cards and the Cloudflare mock figures stay visible with translations; switch to bilingual and confirm each card's summary shows its own translation (Brief Acceptance 6).

## Out of Scope

- Deciding what is a block from computed CSS `display`.
- Changes to X-specific collection or X units.
- Changes to page-region skipping (header, footer, navigation, sidebar) or its switches.
- Adding other tags (such as `aside`, `nav`, `header`, `footer`, `main`, `tr`, or `fieldset`) to the paragraph list.
