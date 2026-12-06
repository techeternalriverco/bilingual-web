# Redesign the options page and popup

## Goal

The options page and the popup look like a finished, friendly product instead of unstyled browser defaults. Settings are grouped into clear cards, each option says what it does, switches look like switches, and the user can always tell that a change was saved. Both pages follow the system's light or dark mode and share one look.

## Why

Both pages currently have no styling at all: raw browser form controls stacked in one column with no grouping or explanation. Lester and his friends use these pages to set their API key, model, language, regions, and hover options, and the current pages feel rough and make the options hard to understand. A clean, consistent design makes the extension feel trustworthy and easier to set up, especially for friends installing it for the first time.

## Scope

- **Options page:** a clean card layout using the system font, with settings grouped into cards such as:
  - OpenRouter account: API key with its storage note, and model.
  - Translation: target language.
  - Page regions: the four region switches.
  - Hover translation: the on/off switch and the modifier key.
  Each option has a short line explaining what it does.
- **Popup:** the same visual style applied to its existing contents: the translate/restore button as the clear primary action, display mode, translation style, the site rule, the settings link, and the no-key and not-available messages.
- On/off options are shown as toggle switches.
- Every change shows clear feedback that it was saved; the API key keeps an explicit save action with its own feedback.
- Both pages follow the system light or dark mode and are readable and usable in both.
- Controls are keyboard reachable, have visible focus, and keep their labels for screen readers.
- UI text stays in English and may be reworded for clarity.
- `docs/behavior.md` is updated wherever it quotes UI text that changes.

## Out of scope

- Any change to what a setting does, its default, or where it is stored.
- New settings or removed settings.
- Translating the UI into other languages.
- Adding a UI component library or CSS framework; the pages stay React with the project's own CSS.
- Restyling the translations, spinners, or errors shown inside web pages.
- A logo, brand colours, or an onboarding flow.

## Acceptance

1. The options page shows its settings in grouped cards (account and model, translation, page regions, hover), each option with a one-line explanation.
2. On/off settings on both pages are toggle switches, and every setting saves with visible confirmation; the API key saves on its explicit action with its own confirmation.
3. The popup shows the same visual style, with the translate/restore button as the primary action and every existing control and message still present.
4. Both pages follow `prefers-color-scheme`, with readable contrast in light and dark mode.
5. Every control on both pages can be reached and operated by keyboard with visible focus, and keeps an accessible label.
6. No setting's behaviour, default, or storage changes, and no new runtime dependency is added besides React; the existing test suite passes, with tests updated only for changed UI text or structure.
7. In a real Chrome, both pages look polished and consistent in light and dark mode, and a first-time user can set the key, model, and language without help. (manual)
