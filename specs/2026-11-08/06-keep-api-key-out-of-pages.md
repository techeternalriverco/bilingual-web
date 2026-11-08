Status: ready_for_planning
# Keep the API key out of web pages

Brief: `briefs/2026-11-08/02-keep-api-key-out-of-pages.md`

## Problem Statement

Every http and https tab runs the content script, and today that script reads the full settings from `chrome.storage.local`, OpenRouter API key included, although it only needs to know whether a key is set. A page that compromises its tab's renderer could read the key and spend the user's OpenRouter credit. Users are also not told that the key sits unencrypted in this browser, or that they can cap what a leaked key can spend.

## Solution

`chrome.storage.local` is restricted to the extension's trusted contexts (background, popup, options) every time the background starts. The content script stops reading storage. It asks the background for **page settings**: the settings without the key, plus a `hasApiKey` flag. The background pushes fresh page settings to every open tab whenever settings change, so live changes from the popup and options keep reaching open pages without a reload. The options page shows a short note next to the API key field about local storage and the OpenRouter credit limit.

## User Stories

1. As a user, I want my OpenRouter key never handed to the scripts that run inside web pages, so that a compromised page cannot steal it.
2. As a user, I want content scripts blocked from reading extension storage at all, so that no future code path can leak the key by accident.
3. As a user, I want page translation to work exactly as before with a key set, so that the security fix costs me nothing.
4. As a user, I want hover translation to keep working, so that nothing I rely on breaks.
5. As a user, I want "always translate" and "never translate" site rules to keep working on page load, so that my site preferences still hold.
6. As a user without a key, I want pages to keep sending nothing, so that the key gate still holds.
7. As a user, I want a change of display mode or style in the popup to restyle an open page at once, so that live switching still works.
8. As a user, I want changing the hover switch or modifier on the options page to apply to open pages at once, so that I don't need to reload.
9. As a user, I want a site rule change to reach the open page's settings at once, with the rule still taking effect from the next load as documented, so that behavior stays as before.
10. As a user, I want setting or clearing my key to reach open pages at once, so that the key gate reflects the current key.
11. As a user, I want a changed target language or model to reach open pages at once, so that the next translation uses them.
12. As a user, I want a note by the key field saying the key is stored only in this browser on this computer, so that I know where it lives.
13. As a user, I want the note to tell me to set a credit limit on the key at OpenRouter, with a link, so that a leak cannot cost much.
14. As a maintainer, I want `docs/behavior.md` to say which contexts may read settings and that local unencrypted storage is an accepted risk, so that later changes keep the rule.

## Implementation Decisions

- **Settings module split**: a storage-free settings module holds the types, constants, `DEFAULT_SETTINGS`, `siteRuleFor`, `hasApiKey`, `PageSettings`, and `toPageSettings`. Everything that touches storage (`getSettings`, `saveSettings`, `saveSiteRule`, `watchSettings`) stays in the existing settings module, which re-exports the pure parts so popup and options keep working unchanged. The page translator and every other module the content script imports use only the storage-free module.
- **Page settings type**: the storage-free module gains `PageSettings` = every `Settings` field except `apiKey`, plus `hasApiKey: boolean`, and one function `toPageSettings(settings)` that builds it. It is the only shape that ever crosses to the content script. The content script's key gate reads `hasApiKey` instead of calling the has-key check on a key.
- **Settings channel** (messaging module):
  - Content script → background: `getPageSettings`, answered with `PageSettings` built from storage. The background responder and the change broadcaster take their settings reader and watcher as injected dependencies, the same way `listenForTranslateRequests(service)` takes its service; the background entry point passes in `getSettings` and `watchSettings`, so the messaging module never imports storage.
  - Background → every tab: `pageSettingsChanged` carrying `PageSettings`, sent from the background's settings watcher. Tabs are found with `tabs.query({})` and messaged with `tabs.sendMessage`; tabs without a content script reject, and those rejections are ignored. No new permission is needed.
  - The content script entry point gets `getSettings`/`watchSettings`-shaped dependencies backed by this channel, so the page translator keeps its injected-dependency design and its behavior. `getPageSettings` counts as unanswered when `sendMessage` rejects or the reply is not a valid `PageSettings`. The content script retries once; if that is also unanswered, the adapter rejects. The page translator already handles a rejected settings read: the site rule falls back to `default`, the toggle sends nothing, and hover sends nothing, matching `docs/behavior.md` ("If the settings cannot be read, the page follows the default rule.").
- **Storage restriction**: the background calls `browser.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` (from `wxt/browser`) as the first statement inside `defineBackground`'s main function, which runs on every service-worker start (Chrome 102+). It is not placed at module top level, because WXT imports entry points at build time and a `browser.*` call there breaks `pnpm build`. A rejection is logged to the background console; it does not stop the background.
- **No content-script storage use**: after this Spec no module the content script imports reads `chrome.storage` (settings, WXT `storage`, or otherwise). The translation cache already lives in the background.
- **Options note**: under the API key field, English copy in the messages module: "Your key is stored only in this browser on this computer. Set a credit limit on this key at OpenRouter so a leaked key can't spend much." with the link text "Manage your OpenRouter keys" pointing to `https://openrouter.ai/settings/keys`, opened in a new tab (`target="_blank"`, `rel="noopener noreferrer"`).
- **Docs**: `docs/behavior.md` gains a "Settings access" section: storage is readable only by background, popup, and options; the content script receives `PageSettings` only and never the key; live changes are pushed by the background; the key is stored unencrypted in the local Chrome profile, an accepted risk for a client-only extension, mitigated by the OpenRouter credit limit note. The existing "API key gate" and "Settings" sections are updated to match.

## Testing Decisions

- Good tests check behavior at module boundaries: what the content script receives, what the background sends, what the options page renders. They do not assert internals.
- Settings module: `toPageSettings` has no `apiKey` property and sets `hasApiKey` correctly for empty, blank, and real keys.
- Messaging: with WXT's fake browser, `getPageSettings` answers `PageSettings` with no `apiKey`; a settings save makes the background send `pageSettingsChanged` without `apiKey` to each tab; a tab whose `sendMessage` rejects does not stop the others.
- Page translator: the existing suite (toggle, hover, site rules, key gate, live display changes) runs on page-settings dependencies and passes unchanged in what it asserts. A test pins that with `hasApiKey: false` nothing is sent; a test pins that a `getPageSettings` unanswered twice (rejected, or an invalid reply) makes the adapter reject, and the page then sends nothing and follows the default site rule.
- Background: a test that the background's main function calls `setAccessLevel` with `TRUSTED_CONTEXTS`. WXT's fake browser does not implement `storage.local.setAccessLevel`, so the test spies on it with `vi.spyOn` and calls the default export's `main()`.
- Static guard: an import-graph test starting at the content script entry point follows value imports (ignoring `import type`) and fails on any value import of `storage` from `#imports`, `wxt/utils/storage`, `@wxt-dev/storage`, or the storage-backed settings module.
- Options page: the note and the link (`href` `https://openrouter.ai/settings/keys`, new tab) render next to the key field.
- Repo-wide checks: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual checks after merge: in real Chrome with the unpacked build, in a page's DevTools, select the extension's content-script context, run `chrome.storage.local.get(null)` and see it fail or return nothing; confirm translation, hover, and a popup style change still work on an open page.

## Out of Scope

- Encryption, passphrases, `storage.sync`, backends or proxies, and any change to how OpenRouter requests are sent (Brief Out of scope).
- Any other settings, UI, or permission changes beyond the note by the key field.
