Status: ready_for_planning
# Options page redesign

Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md`

## Problem Statement

The options page is raw browser form controls stacked in one column with no grouping, no explanation, and no styling. Lester and his friends set their API key, model, language, page regions, and hover options there; the page feels rough, options are hard to understand, and nothing tells the user a change was saved.

## Solution

A clean card layout in the system font. Settings are grouped into four cards: OpenRouter account (API key with its storage note, and model), Translation (target language), Page regions (four switches), and Hover translation (on/off switch and modifier). Each option has a one-line explanation. On/off options are toggle switches. Every change shows an inline "Saved." confirmation; the API key keeps its explicit Save button with its own confirmation. The page follows the system light or dark mode, and every control is keyboard reachable with visible focus and an accessible label. The shared stylesheet, switch, and saved-status pieces built here are reused by the popup in `specs/2026-11-08/12-popup-redesign.md`.

## User Stories

1. As a first-time user, I want settings grouped into clearly titled cards, so that I can find what I need.
2. As a first-time user, I want a short line under each option saying what it does, so that I understand it without help.
3. As a user, I want my OpenRouter key and model together in an "OpenRouter account" card, so that account setup is one place.
4. As a user, I want the storage note and credit-limit link kept next to the key field, so that I still know where the key lives.
5. As a user, I want the API key saved only when I press Save, with a clear "Saved." message after, so that I know it worked.
6. As a user, I want the model picker styled like the rest of the page and still searchable, so that choosing a model feels part of the product.
7. As a user, I want the target language in a "Translation" card, so that it is easy to find.
8. As a user, I want the four page region options as toggle switches in a "Page regions" card, so that on/off is obvious.
9. As a user, I want hover translation's on/off as a toggle switch and its modifier next to it, so that the two belong together.
10. As a user, I want every change to show "Saved." next to it, so that I can trust the change stuck.
11. As a user, I want a clear message if a save fails, so that I know to try again.
12. As a user in dark mode, I want the page dark and readable, so that it matches my system.
13. As a user in light mode, I want the page light and readable, so that it matches my system.
14. As a keyboard user, I want to reach and operate every control with visible focus, so that I can use the page without a mouse.
15. As a screen-reader user, I want every control to keep its label and switches to announce their state, so that the page is usable for me.
16. As a maintainer, I want one shared stylesheet with named colour tokens, so that the popup can share the look.

## Implementation Decisions

- **Shared stylesheet**: one plain CSS file, `assets/ui.css`, shared by the options page and the popup. It is imported only from `entrypoints/options/main.tsx` and `entrypoints/popup/main.tsx`, never from `App.tsx`, `utils/messages.ts`, or any module the content script can reach, so it never ships into host pages and RTL tests (which render `App`) do not load it. Colour tokens are opaque hex values (no `rgba` or `color-mix`) so the contrast test can compute them. It defines colour, spacing, radius, and font tokens as CSS custom properties on `:root`, sets `color-scheme: light dark`, and overrides the colour tokens under `@media (prefers-color-scheme: dark)`. Font: the system UI font stack (`system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`). It styles cards, headings, help text, text inputs, selects, buttons (primary and secondary), the switch, the saved status, links, and a `:focus-visible` ring (2 px outline in the accent token with offset) on every interactive element. No CSS framework, no new dependency.
- **Card layout**: a centred column (max width about 640 px) of cards, each a `<section aria-labelledby>` pointing at its `h2` title (so it is a named `region` landmark), with its options. Each option row has its label, its control, and a one-line help text tied to the control with `aria-describedby`.
- **Cards and help text** (English, in the messages module). Existing accessible labels stay exactly as they are ("OpenRouter API key", "Model", "Hover modifier key", and the rest); the short names below only refer to them:
  - "OpenRouter account": API key ("Your key from openrouter.ai. Translation requests are billed to it.") with the existing storage note and link; Model ("The model that translates. You pay OpenRouter's price for it.").
  - "Translation": Target language ("The language pages are translated into.").
  - "Page regions": the existing hint as the card's description. The current `fieldset` with legend "Translate these page regions too" is dropped in favour of the card heading. One switch per region with help: Header "Translate the site's header too.", Footer "Translate the site's footer too.", Navigation "Translate the site's navigation menus too.", Sidebar "Translate the site's sidebars too."
  - "Hover translation": switch "Hover translation" ("Hold a key while pointing at a paragraph to translate just that paragraph."); Modifier ("The key to hold.").
- **Switch component** (`components/Switch.tsx`): a reusable component rendering a native `<input type="checkbox" role="switch">` with its `<label>`, styled as a track and thumb via CSS. Native semantics give Space to toggle, focus, and the checked state to assistive technology.
- **Saved status** (`components/SavedStatus.tsx`): a reusable inline status element (`role="status"`, polite) next to each control. After a save resolves it shows "Saved." for about 2 s, then clears; if the save rejects it shows "Couldn't save. Try again." until the next change. It uses the existing `messages.saved` string ("Saved."). Settings saves already return promises; the components await them. The API key's Save button shows the same status after its save, including the failure text when the save rejects (today `ApiKeyField` awaits with no catch).
- **Model list focus**: the model listbox keeps focus in its input with `aria-activedescendant`; the stylesheet styles `[role="option"][aria-selected="true"]` as the visibly highlighted option, so keyboard selection is visible.
- **Behaviour unchanged**: no setting's meaning, default, storage key, or save helper changes. The region and hover switches keep calling the same save helpers as today.
- **Docs**: `docs/behavior.md` lines that quote options-page UI text that changes are updated: the page regions line ("four checkboxes under 'Translate these page regions too'" becomes four switches in the "Page regions" card) and any other changed quote. A new line under Settings states the save-feedback rule: on both pages every change shows "Saved." for about 2 s after it is saved, or "Couldn't save. Try again." until the next change when it fails; the API key shows it after Save.

## Testing Decisions

- Good tests use React Testing Library queries by role and name, as a user would, not class names.
- Cards: the page shows four `region` landmarks (named by their headings) "OpenRouter account", "Translation", "Page regions", "Hover translation", each containing its controls.
- Help text: each control has an accessible description (`toHaveAccessibleDescription`).
- Switches: region and hover on/off controls are `role="switch"`, toggle with Space via `user-event`, and save the same values as today.
- Saved status: after each control's change resolves, a `role="status"` near it reads "Saved."; with `fakeBrowser.storage.local.set` made to reject once (so the real save helper rejects) it reads "Couldn't save. Try again.", for a switch, a select, and the API key form; the API key shows "Saved." only after Save is pressed.
- Contrast: a test reads `assets/ui.css`, extracts the hex colour tokens for light and dark, and asserts in both schemes:
  - at least 4.5:1: body text on page background and on card background; help text on card; link on card; primary button text on accent; secondary button text on its background; "Saved." status colour on card; error status colour on card; placeholder text on input background; highlighted model option text on its background.
  - at least 3:1 against the card background (WCAG 1.4.11): focus ring, switch track off and on, switch thumb on its track, input and select borders.
- Focus: a test asserts the stylesheet has a `:focus-visible` rule covering inputs, selects, buttons, links, and switches (string check; jsdom does not render focus).
- Existing tests: updated only where UI text or structure changed (for example `RegionSettings.test.tsx` no longer finds the `group` legend); behaviour assertions (what is saved, defaults) stay.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual checks after merge: in real Chrome, the options page in light and dark mode looks polished; a first-time user sets key, model, and language without help; Tab through every control and see the focus ring.

## Out of Scope

- The popup's redesign: `specs/2026-11-08/12-popup-redesign.md`.
- Any change to what a setting does, its default, or storage; new or removed settings; UI translation; component libraries or CSS frameworks; in-page translation, spinner, or error styles; logo, brand colours, onboarding (Brief Out of scope).
