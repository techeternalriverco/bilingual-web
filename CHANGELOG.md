# Changelog

All notable changes to this component, newest first. One release per delivered change; versions are MAJOR.MINOR.PATCH, and each entry says what users can see.

## [0.5.0] - 2026-11-09

### Changed

- Links in the original stay links in the translation, at the place the translation puts them, and open the same page.
- @mentions, #hashtags, $cashtags, and web addresses appear in the translation exactly as in the original.
- Emoji shown as pictures, such as on X, appear in the translation as the same pictures.

Brief: `briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md`

## [0.4.0] - 2026-11-09

### Changed

- Translations keep the line breaks and blank lines of the original text, such as the paragraphs of a multi-paragraph post on X.
- In bilingual mode, a blank line separates a body paragraph from its translation; list items, table cells, and headings keep their tight spacing.
- On X, the "Show more" link is no longer translated.

### Fixed

- On X, expanding a long post with "Show more" replaces the old translation with a translation of the whole post.

Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md`

## [0.3.0] - 2026-11-09

### Added

- Every web page shows a small translate button half tucked against the right edge; it slides into view when you point near it or Tab to it.
- Clicking the button translates the page, and clicking again shows the original, just like `Alt+A`; a green check shows while the page is translated.
- Drag the button up or down along the right edge; its position is kept for every site and after restarting Chrome.
- Without an API key, the button opens the settings page.
- A "Show floating translate button" switch in the popup and the settings page turns the button off or on for every open tab at once.

### Changed

- The button is hidden on sites set to "Never translate", inside embedded frames, and in fullscreen.

Brief: `briefs/2026-11-09/10-floating-translate-button.md`

## [0.2.0] - 2026-11-09

### Added

- The popup shows the loaded extension version (for example `v0.2.0`) next to the Settings link, in every popup state, matching the version at `chrome://extensions`.

Brief: `briefs/2026-11-09/09-show-the-version-in-the-popup.md`
