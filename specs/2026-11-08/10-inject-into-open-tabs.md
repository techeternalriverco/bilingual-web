Status: ready_for_planning
# Inject into tabs opened before the extension loaded

Brief: `briefs/2026-11-08/06-translate-tabs-open-before-load.md`

## Problem Statement

Chrome only injects the content script into pages loaded after the extension starts. A tab open before an install, update, or reload has no content script, so the popup shows "Not available on this page" and `Alt+A` does nothing until the user reloads the tab. On single-page apps like X, moving between posts never reloads, so such a tab stays unusable for as long as it is open, and every extension update causes it again.

## Solution

When the popup opens or `Alt+A` is pressed and the active tab's content script does not answer, the extension injects the content script into that tab on demand and tries again. The page then behaves as if it had loaded with the extension. Injecting never leaves two live content scripts in a tab. Pages Chrome forbids (`chrome://`, the Web Store) still show "Not available on this page". The only new permissions are `scripting` and `activeTab`, which add no install-time warning.

## User Stories

1. As a reader with an X tab open from before an update, I want the popup to show its normal controls, so that I don't have to reload the tab.
2. As a reader, I want `Alt+A` to translate a tab opened before the extension loaded, so that the shortcut always works.
3. As a reader, I want the popup's translate button to work after injection, so that the popup is fully usable.
4. As a reader, I want hover translation to work after injection, so that the injected page behaves like a fresh one.
5. As a reader, I want site rules (`always`, `never`) to apply after injection as on a freshly loaded page, so that my preferences hold.
6. As a reader, I want opening the popup or pressing `Alt+A` repeatedly never to create a second content script, so that translations, listeners, and observers are never duplicated.
7. As a reader who reloads the extension while a tab is translated, I want the old script's translations cleaned up when the new one takes over, so that the page never shows two sets of translations.
8. As a reader on a `chrome://` page or the Web Store, I want the popup to keep saying "Not available on this page", so that nothing odd happens there.
9. As a user installing the extension, I want no new install-time permission warning, so that the update stays trustworthy.
10. As a maintainer, I want `docs/behavior.md` to state the injection rules and permissions, so that later changes keep them.

## Implementation Decisions

- **Permissions**: the manifest adds `scripting` and `activeTab` to `permissions`. Host permissions are unchanged. Opening the popup and the keyboard command are both user gestures that grant `activeTab` for the active tab.
- **Ensure-then-send**: the messaging module's active-tab send (used by the popup's status request, the popup's toggle, and the background's command handler) changes to: send the message; if the tab does not answer (send rejects or the reply is not a valid page status), inject the content script into that tab with `browser.scripting.executeScript({ target: { tabId }, files: [<built content script path>] })`, then send once more. After an injection the retry first sends `getPageStatus` (which waits until the page is ready); a toggle request is then sent only when the page reports `original`. So on an `always` site, where the fresh script translates on start, `Alt+A` ends translated instead of toggling back to the original. If injection rejects (restricted pages) or the second send fails, the result is "unavailable", exactly as today. The built path is the content script's output file name (`content-scripts/content.js`); a test pins that the built zip contains it.
- **Concurrency**: one injection per tab at a time. A per-tab in-flight injection promise in the injecting context is reused by concurrent requests from that context. Cross-context races (popup and command at once) are safe because of the next rule.
- **Single live instance**: the content script uses WXT's `ContentScriptContext` (`main(ctx)`). WXT invalidates an older instance in the same tab when a new one starts. On `ctx.onInvalidated`, the content script restores the page (removes every translation, error, spinner, wrapper, attribute, and stylesheet it inserted, as restore does), stops its observers and timers, and removes its runtime message, keyboard, and pointer listeners. After invalidation, work still in flight (a pending toggle waiting on settings, the `always` start, a hover request, a batch reply) starts nothing and inserts nothing. So repeated injection, or injection over an orphaned script from a build that uses `ctx`, ends with one live instance and one set of translations.
- **One-time upgrade limit**: the content script shipped before this Spec does not listen for invalidation, so a tab translated by that version keeps its old translations and listeners once after updating to this version; reloading the tab clears it. Later updates clean up on their own. This is accepted and written into the docs.
- **No other change**: translation, settings, and the popup's look are unchanged. The injected script reads page settings and its site rule on start like any freshly loaded page, so an `always` rule translates the page right after injection.
- **Docs**: `docs/behavior.md` Toggle and Extension surfaces sections gain the on-demand injection rule (when it happens, retry once, status-before-toggle after injection, restricted pages unchanged, one live instance, invalidation cleanup, the one-time upgrade limit), and the permissions are listed with why each is needed. The existing line "When no content script answers (`chrome://` pages, the Web Store, tabs opened before the extension loaded), nothing happens." is rewritten, since tabs opened before load now work.

## Testing Decisions

- Good tests use WXT's fake browser with spies on `tabs.sendMessage` and `scripting.executeScript` and assert what the popup, command, and content script do, not internals.
- Ensure-then-send: first send rejects, injection resolves, second send answers: the status and toggle results are the normal ones, and `executeScript` was called once with the active tab id and the content script file.
- Restricted page: injection rejects: result is unavailable and no second send happens; the popup shows "Not available on this page".
- Already present: first send answers: no injection.
- Concurrency: two concurrent status requests on a tab with no content script cause one injection.
- Single instance: starting the content script's main twice in one jsdom document (simulating WXT's started event) leaves one live translator: after toggling, each paragraph has exactly one translation; the invalidated instance's listeners no longer respond to messages or hover; invalidation of a translated page restores `body.innerHTML` byte-for-byte.
- Manifest: `scripts/check-zip.mjs` is extended to require `scripting` and `activeTab` in `permissions`, exactly the current `host_permissions`, and the entry `content-scripts/content.js` in the zip; `pnpm check:zip` runs it locally.
- `always` site: injecting on `Alt+A` for a tab whose site rule is `always` ends `translated`.
- Invalidation during in-flight work: invalidating while a toggle awaits settings, or while a batch is pending, leaves the page byte-for-byte restored and inserts nothing later.
- Existing suite passes: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual checks after merge: with an X post open, reload the extension at `chrome://extensions`, open the popup on that tab: normal controls show and translating works without reloading; press `Alt+A` several times and confirm one set of translations; translate a tab, reload the extension, open the popup on that tab: the old translations disappear, the button reads "Translate page", and translating yields one set (this checks WXT invalidation across a reload, which jsdom cannot); open the popup on `chrome://extensions` and see "Not available on this page"; confirm Chrome shows no new permission warning on update.

## Out of Scope

- Injecting into every open tab on install or update, broader host permissions, and any change to translation, settings, or the popup's look (Brief Out of scope).
