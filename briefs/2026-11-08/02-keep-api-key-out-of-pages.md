# Keep the OpenRouter API key out of web pages

## Goal

The user's OpenRouter API key stays inside the extension's own trusted parts: the background service worker, the popup, and the options page. The content script that runs in every web page never holds the key and cannot read it from storage, yet page translation, hover translation, site rules, and live settings changes work exactly as before. The options page tells the user plainly where the key is kept and how to limit the damage if it leaks.

## Why

Today every http and https tab loads the full settings, API key included, into its content script, although the content script only needs to know whether a key is set. A page that compromises its tab's renderer could take the key and spend the user's OpenRouter credit. Chrome treats content scripts as less trusted than extension pages, and `chrome.storage.local` is open to them by default. Lester and his friends each pay for their own key, so a leaked key is real money. The key is still stored unencrypted on the user's machine; a client-only extension cannot fix that, so the user should know it and cap the key's spending on OpenRouter.

## Scope

- `chrome.storage.local` is restricted to trusted extension contexts, so content scripts cannot read it.
- The content script gets the settings it needs from the extension's trusted side. What it receives never contains the API key, only whether a key is set.
- Settings changes made in the popup or options page still reach every open page at once, as they do today: display mode, style, hover switch and modifier, site rules, target language, model, and the key being set or cleared.
- The options page shows a short note by the API key field: the key is stored only in this browser on this computer, and the user should set a credit limit on the key at OpenRouter, with a link to OpenRouter's key settings. The note is in English, like the rest of the UI.
- `docs/behavior.md` records the new rules: which contexts can read settings, that the content script never receives the key, and that storing the key unencrypted on the local machine is an accepted risk.

## Out of scope

- Encrypting the key, or a passphrase or unlock step.
- Moving any setting to `chrome.storage.sync` or any server.
- A proxy or backend that holds the key.
- Changing how or where requests to OpenRouter are sent; the background service worker already sends every request.
- Any other settings, UI, or permission changes beyond the note by the key field.

## Acceptance

1. No code path delivers the API key to the content script: the settings the content script receives contain no `apiKey` value, only a set/not-set flag.
2. The extension restricts `chrome.storage.local` to trusted contexts on startup, so a call to `chrome.storage.local.get` from the content script fails or returns nothing.
3. With a key set, toggling a page translates it, and hover translation, site rules (always and never), and the key gate behave as `docs/behavior.md` describes; the existing test suite passes.
4. A change saved in the popup or options page (display mode, style, hover switch and modifier, site rule, key set or cleared) reaches an already open page without reloading it.
5. The options page shows the note about local storage and the OpenRouter credit limit next to the API key field, with a working link to OpenRouter's key settings.
6. `docs/behavior.md` states the access rules and the accepted local-storage risk.
7. In a real Chrome with the unpacked build, inspecting a page's content script context shows no API key in its settings, and translation still works end to end. (manual)
