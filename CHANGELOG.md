# Changelog

All notable changes to this component, newest first. One release per delivered change; versions are MAJOR.MINOR.PATCH, and each entry says what users can see.

## [0.17.0] - 2026-12-19

### Added

- The extension now displays a custom dual-tile bilingual icon ("A" and "文" inside a dark charcoal squircle on a transparent background) in the Chrome toolbar and on the Chrome extensions page, replacing Chrome's default gray "b" placeholder.

Brief: Add custom E1 dual-tile extension icon for Chrome toolbar and extensions page

## [0.16.2] - 2026-12-19

### Fixed

- The YouTube bilingual subtitle error bar no longer stays pinned beneath successfully translated subtitles when a distant lookahead batch or earlier segment fails; per-batch errors now appear only while playing an untranslated failed cue, while invalid API key and exhausted credit errors still appear immediately until resolved.
- Clicking Retry on the YouTube subtitle error bar now prioritizes failed captions at or after the current playback position before older skipped segments so the subtitle on screen recovers first.

Brief: Scope YouTube subtitle error bar to active playback instead of global lookahead failures

## [0.16.1] - 2026-12-19

### Fixed

- YouTube bilingual subtitle translation now splits batches to at most 10 captions, aligns numbered replies tolerantly with partial caching, and automatically performs a one-time split or missing-caption recovery when a model returns an unexpected format, reducing whole-batch translation errors during live playback.

Brief: Make YouTube subtitle batch translation resilient to badResponse failures

## [0.16.0] - 2026-12-19

### Changed

- The YouTube player bilingual subtitles button now displays a two-tone overlapping bilingual tiles icon ("A" and "文") with a transparent separation cutout, making it easier to distinguish from YouTube's native CC control while keeping the active red underline.

Brief: Update YouTube bilingual subtitle button icon to dual-tile bilingual design

## [0.15.0] - 2026-12-15

### Added

- YouTube bilingual subtitles now hide automatically during pre-roll and mid-roll ads (leaving native captions visible and pausing lookahead translation) and restore seamlessly when the main video resumes.
- YouTube bilingual subtitles, notices, and error messages now lift automatically above YouTube's bottom control bar when player controls are visible and settle back down when controls auto-hide.
- Clicking the YouTube bilingual subtitles button on a video with no English captions, or while the target language is already set to English, now keeps native captions visible without sending translation requests and shows a clear status notice.
- Failed YouTube subtitle translation batches now keep playing with English cues visible, cache nothing, and show a non-intrusive error bar with a Retry button to retry only the failed cues.
- Clicking the YouTube bilingual subtitles button on a watch tab left open across an extension install, update, or reload now recovers caption capture automatically when permitted, or shows a clear reload prompt instead of failing silently.

### Changed

- Switching the target language to English while YouTube bilingual subtitles are active now stops subtitles immediately without sending further translation requests and shows a status notice.

Brief: Harden YouTube bilingual subtitle playback states and edge cases

## [0.14.0] - 2026-12-15

### Added

- YouTube watch pages now show a dedicated bilingual subtitles button in the player control bar next to native CC (OFF by default, resetting to OFF whenever you switch videos). Clicking it translates upcoming English captions ahead of playback and shows an in-player overlay with English on top and the translation below across normal, theater, and fullscreen views, following your target language and display mode live while hiding YouTube's native captions until you turn it off.
- Without an OpenRouter API key, clicking the YouTube subtitles button opens the settings page instead of sending translation requests.

### Changed

- The YouTube player bilingual subtitles button remains available and works on click even when YouTube is set to "Never translate" or the webpage floating button is turned off, while webpage translation, hover translation, and the floating button continue following your site rules and skip the subtitle overlay and player button.

Brief: Add YouTube player bilingual subtitle button, overlay, and lookahead translation

## [0.13.0] - 2026-12-15

### Added

- Background translation now supports a dedicated subtitle mode that translates spoken video captions naturally and concisely using the video title and optional preceding lines for context, with Taiwan vocabulary and punctuation for Traditional Chinese (Taiwan) and an isolated translation cache that never collides with webpage translations.

Brief: Add subtitle translation mode and isolated cache to background translation service

## [0.12.0] - 2026-12-15

### Added

- On YouTube watch pages, the extension passively captures the player's own English captions without adding new Chrome permissions or sending translation requests, prefers manual English tracks over auto-generated English tracks, merges fragmented auto-generated captions into clean sentence-level timestamped cues, and resets captured captions immediately when navigating to another video or reloading the extension.

### Fixed

- Restored the required Lucide ISC license notice in the built content script bundle.

Brief: Capture and parse YouTube English captions with ASR sentence merging

## [0.11.2] - 2026-12-08

### Changed

- No visible change; internal pre-commit comment-checking tooling update.

Brief: Block added comments in pre-commit

## [0.11.1] - 2026-12-08

### Changed

- No visible change; internal lint, formatting, and pre-commit tooling cleanup.

Brief: Enforce Lint and Formatting with Pre-Commit Hook

## [0.11.0] - 2026-12-04

### Added

- Once you translate a page, later pages you open in the same tab on the same site, including a reload, start translated on their own, with the translate button showing it. It stops when you show the original, go to another site in that tab, close the tab, or restart the browser. Other tabs and your site rules are not affected, and "Never translate" still wins.

Brief: Keep a Tab Translating Across Pages on the Same Site

## [0.10.1] - 2026-12-04

### Fixed

- Pages laid out as cards, with collapsible sections, figures, lists, or tables inside other content, no longer lose content in translation-only mode: each card heading, card body, figure, and caption is translated in place and stays visible, instead of collapsing into one line or disappearing.

Brief: Keep Structural Containers Visible When Translating

## [0.10.0] - 2026-12-04

### Changed

- Pages that mark their whole page as "do not translate", as many web apps and admin dashboards do, are now translated when you ask: Translate page and hover translation work there like on any other page. Parts of a page marked "do not translate" inside it still stay as they are.

Brief: Translate Pages That Opt Out at the Root

## [0.9.0] - 2026-12-02

### Changed

- On X, a post with several paragraphs is translated paragraph by paragraph: in bilingual mode each paragraph is followed by its own translation, and translation-only mode shows one translation per paragraph. Links and @mentions keep working, "Show more" still expands the post, and the view follows the expanded text. Single-paragraph posts and X Articles look as before.

Brief: Translate X Posts Paragraph by Paragraph

## [0.8.0] - 2026-12-02

### Added

- On X, if the page no longer matches what the extension knows about X, Translate page translates the page's text the way it does on any other site after a few seconds, instead of doing nothing.

### Fixed

- Translate page works on the redesigned X again: posts on the timeline, profiles, and single-post pages, quoted posts included, and the title and body of X Articles are translated, while names, handles, counts, buttons such as "Show more", and navigation stay as they are.

Brief: Translate Posts and Articles on the New X

## [0.7.0] - 2026-11-11

### Added

- X Articles are now translated: the title and each paragraph, heading, list item, and quote get their own translation under them, on both the post page and the article page, while images and videos stay as they are.

Brief: `briefs/2026-11-11/15-translate-x-articles.md`

## [0.6.1] - 2026-11-11

### Fixed

- Links in translations now show the same color as the original links, such as X's blue for @mentions and web addresses, including with the Grey text and Dashed underline styles.

Brief: `briefs/2026-11-11/14-match-link-color-in-translations.md`

## [0.6.0] - 2026-11-11

### Changed

- When the translation drops an @mention, #hashtag, $cashtag, or web address, it still shows up as a link: on its matching text if the translation kept it, otherwise at the end of the translation.

### Fixed

- On X, @mentions now appear as links in their place in the translated post instead of being cut out of it.
- On X, a post is translated as one piece, so no separate translation appears under a mention.

Brief: `briefs/2026-11-11/13-keep-mentions-and-urls-in-x-translations.md`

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
