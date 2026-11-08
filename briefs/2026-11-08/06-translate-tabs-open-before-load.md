# Translate tabs that were open before the extension loaded

## Goal

Opening the popup or pressing `Alt+A` works on any normal web page, including tabs that were already open when the extension was installed, updated, or reloaded. The user no longer sees "Not available on this page" on a page like an X post and no longer has to reload the tab first.

## Why

Chrome only injects the extension's content script into pages loaded after the extension starts. A tab that was open before an install, update, or reload has no content script, so the popup cannot reach it and shows "Not available on this page". Lester confirmed that reloading the tab fixes it. X makes it worse: it is a single-page app, so moving between posts never reloads the tab, and an X tab opened before an update stays unusable for as long as it is open. Lester and his friends read X a lot, and every extension update triggers this.

## Scope

- When the popup opens, or `Alt+A` is pressed, and the active tab's content script does not answer, the extension injects the content script into that tab and tries again, without the user reloading the page.
- After that injection the page behaves as if it had loaded with the extension: the popup shows the translate button, the toggle works, and hover translation and site rules apply.
- A tab never ends up with two content scripts: injecting into a tab that already has one does not run it twice.
- Pages where Chrome forbids extensions (`chrome://` pages, the Chrome Web Store) still show "Not available on this page", and nothing else changes for them.
- Any new permission is limited to what on-demand injection into the active tab needs and adds no new install-time warning.
- `docs/behavior.md` records the new behaviour and permissions.

## Out of scope

- Injecting into every open tab when the extension is installed or updated.
- Broader host permissions than the extension has today.
- Any change to translation itself, settings, or the popup's look.

## Acceptance

1. With the active tab lacking a content script, opening the popup injects it and the popup shows the normal controls instead of "Not available on this page".
2. With the active tab lacking a content script, `Alt+A` injects it and translates the page.
3. After injection, toggling, hover translation, and site rules work on that tab as on a freshly loaded page.
4. Opening the popup or pressing `Alt+A` repeatedly on a tab never produces a second content script: listeners, observers, and inserted translations are not duplicated.
5. On a `chrome://` page the popup still shows "Not available on this page" and nothing is injected.
6. The manifest adds only the permissions on-demand injection needs, and they add no install-time warning beyond today's; `docs/behavior.md` lists them.
7. The existing test suite passes.
8. In a real Chrome, with an X post open, reloading the extension at `chrome://extensions` and then opening the popup on that X tab shows the normal controls and translates the post without reloading the tab. (manual)
