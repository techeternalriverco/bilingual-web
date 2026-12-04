Status: ready_for_planning
# Translate pages that opt out at the root

Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate Pages That Opt Out at the Root.md`

## Problem Statement

Many web apps and admin dashboards, such as the GeFeiSites admin at `https://gefeisites.lester-account.workers.dev/admin`, put `translate="no"` on the `<html>` or `<body>` element to stop browsers from translating the whole page automatically. bilingual-web treats every element inside `[translate="no"]` as excluded content, so on such a page nothing is collected and nothing is hovered: the user presses `Alt+A`, the popup toggle, or the floating translate button, and nothing happens. The extension looks broken, even though the user asked for a translation explicitly.

## Solution

`translate="no"` on the `<html>` or `<body>` element no longer excludes the page's content. Page translation (popup toggle, keyboard command, floating button, and `always` site rules) and hover translation treat such a page like any other page. `translate="no"` on any element inside the body, `.notranslate` anywhere, and every other exclusion keep excluding their content as today.

## User Stories

1. As a reader of a page whose `<html>` element has `translate="no"`, I want page translation to insert translations under its paragraphs, so that an explicit request is not silently ignored.
2. As a reader of a page whose `<body>` element has `translate="no"`, I want page translation to insert translations under its paragraphs, so that the page translates like any other.
3. As a reader of a page whose `<html>` or `<body>` element has `translate="no"`, I want hover translation to translate the hovered paragraph, so that hover works there too.
4. As a reader, I want an element inside the page marked `translate="no"`, and anything marked `.notranslate`, to stay untranslated while the other paragraphs are translated, so that site authors can still protect names, code, and labels.

## Implementation Decisions

- The `translate="no"` exclusion no longer applies when the attribute sits on the `<html>` or `<body>` element. Only those two elements are exempt; `translate="no"` on any other element, at any depth, still excludes it and its content from collection, own text, hover targeting, and translation-only display rules, exactly as today.
- `.notranslate` keeps today's behaviour everywhere, including on `<html>` and `<body>` (a page whose root carries `.notranslate` stays untranslated). The exemption covers the `translate` attribute only.
- The exemption applies wherever the shared exclusion rule is used: page collection, content added later, hover targeting, changed-text re-translation, segmented X post copies, and the display stylesheet. No path keeps a private copy of the old rule.
- A nested `translate="yes"` inside an excluded element does not re-include content; this Spec does not change that.
- No setting, toggle, or per-site override is added.
- `docs/behavior.md` Paragraphs and Hover sections are updated in the same change to state that `translate="no"` on `<html>` or `<body>` does not exclude the page, while `.notranslate` on them still does.

## Testing Decisions

- Test external behaviour: which paragraphs get collected, translated, or hovered on a given DOM, not how the exclusion selector is built.
- Cover: `translate="no"` on `<html>` with a Simplified Chinese paragraph and target `zh-TW` gets a translation; `translate="no"` on `<body>` gets translations; an inner `translate="no"` element stays untranslated while its siblings translate, including when the root also carries `translate="no"`; hover over a paragraph on a page whose `<html>` has `translate="no"` sends it; `.notranslate` on `<html>` or `<body>` still excludes the page.
- Prior art: the existing exclusion tests in the paragraph collector, page translator, and page display test files.
- Manual check after merge: in real Chrome, open `https://gefeisites.lester-account.workers.dev/admin`, press the translate button, and confirm Traditional Chinese translations appear under the page's paragraphs (Brief Acceptance 5).

## Out of Scope

- Ignoring `translate="no"` or `.notranslate` on elements inside the page.
- A setting, toggle, or per-site override for this behaviour.
- `.notranslate` on the `<html>` or `<body>` element; it keeps today's behaviour.
- Any change to language detection or to how Simplified and Traditional Chinese are told apart.
