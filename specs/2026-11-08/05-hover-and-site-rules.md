Status: ready_for_planning
# Hover translation and per-site rules

Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`

Depends on:
- `specs/2026-11-08/01-extension-shell-and-settings.md`: the settings module, the options page, the messages module, and `docs/behavior.md`.
- `specs/2026-11-08/02-page-translation-toggle.md`: the paragraph collector, translation controller, toggle entry point, and popup.
- `specs/2026-11-08/03-lazy-dynamic-and-cache.md`: the persistent cache and debounced batching hover requests reuse.
- `specs/2026-11-08/04-display-modes-and-errors.md`: per-paragraph rendering with styles and inline errors that a hover translation reuses.

## Problem Statement

Lester often wants just one paragraph translated, not the whole page. And on sites he always reads in a foreign language he has to press the shortcut every time, while on sites he never wants translated a stray shortcut press still translates them.

## Solution

With hover translation on, holding the chosen modifier key (Shift by default; Alt or Ctrl selectable on the options page) while the pointer is over an untranslated paragraph translates only that paragraph. The popup sets a per-site rule: "always translate this site" makes its pages translate on load; "never translate this site" disables the shortcut, the popup's translate action, and auto-translate there. Rules persist across restarts.

## User Stories

1. As a reader, I want to hold Shift over a paragraph to translate just that paragraph, so that I can check one passage cheaply.
2. As a reader, I want only the hovered paragraph translated, so that I don't pay for the rest of the page.
3. As a reader, I want hovering an already-translated paragraph to do nothing, so that I don't send it twice.
4. As a reader, I want to choose Shift, Alt, or Ctrl on the options page, so that the modifier doesn't clash with my habits.
5. As a reader, after switching to Alt, I want Shift to stop triggering hover translation, so that only my chosen key works.
6. As a reader, I want to turn hover translation on or off on the options page, so that it never surprises me.
7. As a reader, I want hover translation to respect the same exclusions and target-language skip, so that code and inputs stay untouched.
8. As a reader, I want a hover-translated paragraph to use my current mode and style, so that it looks like the rest.
9. As a reader, I want restoring the page to also remove hover translations, so that restore is complete.
10. As a reader, I want to mark a site "always translate" from the popup, so that its pages translate as soon as they load.
11. As a reader, I want to mark a site "never translate" from the popup, so that the shortcut and auto-translate do nothing there.
12. As a reader, I want to clear a site's rule from the popup, so that it goes back to default.
13. As a reader, I want site rules to survive a browser restart, so that I set them once.
14. As a reader, I want a site rule to apply to the whole hostname, so that every page on the site behaves the same.
15. As a user without a key, I want "always translate" sites not to send requests, so that the key gate still holds.

## Implementation Decisions

- Settings module gains `hoverEnabled` (boolean, default `true`), `hoverModifier` (`shift` | `alt` | `ctrl`, default `shift`), and `siteRules` (map of hostname to `always` | `never`).
- Hover: the content script tracks the pointer's current element and listens for `keydown` of the chosen modifier (and `mousemove` with the modifier held). It resolves the nearest collected paragraph from the target and, if untranslated and not excluded, sends it alone through the translation controller (reusing rendering, cache, and errors). Only the modifier from settings counts; the content script updates on settings change. Hover translations do not change the page's translated/original state: toggling from original translates the rest of the page and skips paragraphs hover already did; restore removes every inserted translation, hover ones included, and is reachable via the toggle whenever any translation is on the page.
- Options page gains a hover on/off switch and a modifier choice.
- Site rules: keyed by `location.hostname`. The popup gets the hostname from the content script over messaging (no `tabs` permission) and shows it and a three-way control: default, always, never.
- On page load the content script reads the rule: `always` starts the translated state automatically (subject to the has-key check); `never` makes the toggle entry point a no-op, and the popup shows translate as disabled with the note "Translation is off for this site." Hover translation follows `never` too. Changing a rule in the popup takes effect from the next page load; the open page keeps its current state. Popup strings, in the messages module: "This site:", "Default", "Always translate", "Never translate".
- `docs/behavior.md` gains: hover translation and site-rule semantics.

## Testing Decisions

- Good tests drive the content script with synthetic keyboard and pointer events in jsdom and assert what reaches the translation service.
- Hover: Shift held over a paragraph sends only that paragraph; after changing the modifier setting to Alt, Shift sends nothing and Alt sends it; hover off sends nothing; an already-translated paragraph is not re-sent.
- Site rules: with `always` for the hostname, loading the content script starts translation; with `never`, the toggle and hover send nothing; rules persist in storage; with no key, `always` sends nothing.
- Popup and options: controls write the expected settings.
- Prior art: controller and settings tests from earlier Specs.
- Manual checks after merge: on a live site, hold Shift over a paragraph; switch to Alt in options and retry; set always/never on a site, restart Chrome, confirm behaviour.

## Out of Scope

- Selection translation, floating button, context menus, and per-site CSS selector rules (Brief Out of scope).
