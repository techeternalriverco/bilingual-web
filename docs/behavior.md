# Behavior

Lasting product rules for bilingual-web. When a change adds or modifies a rule, update this document in the same change.

## Settings

All settings live in one typed module, `utils/settings.ts`, shared by the popup, options page, background, and content script.

- **Storage:** `chrome.storage.local` only, under the key `settings`. Settings never leave the user's machine except as the OpenRouter request itself.
- **Defaults:** a field that has never been saved reads as its default.

| Field | Type | Default | Meaning |
|---|---|---|---|
| `apiKey` | string | `""` (empty) | The user's own OpenRouter API key. |
| `model` | string | `openai/gpt-6-luna` | OpenRouter model id used for translation. |
| `targetLanguage` | BCP 47 code | `zh-TW` | Language that pages are translated into. |

## Target language choices

The options page offers a fixed list, each shown as its name followed by its code (for example "Traditional Chinese (Taiwan) (zh-TW)"). The stored value is the BCP 47 code. The default is `zh-TW`.

| Code | Shown as |
|---|---|
| `zh-TW` | Traditional Chinese (Taiwan) |
| `zh-CN` | Simplified Chinese (China) |
| `en` | English |
| `ja` | Japanese |
| `ko` | Korean |
| `es` | Spanish |
| `fr` | French |
| `de` | German |

## Model choice

- The options page loads the model list from OpenRouter's public endpoint `https://openrouter.ai/api/v1/models`.
- Typing in the model dropdown filters the list by case-insensitive substring of the model id or name.
- If the list fails to load (network error or non-OK response), the dropdown still shows the saved (or default) model, the saved model is unchanged, and the page shows "Couldn't load the model list. Your saved model is kept."

## API key gate

- The options page saves the key with surrounding whitespace trimmed.
- An API key counts as set only when it is non-empty after trimming whitespace (`hasApiKey`).
- While no key is set, the popup shows "Set your OpenRouter API key to start translating." with an "Open settings" link to the options page, and offers no translate action.
- Every translate path checks `hasApiKey` before sending any request; no request is sent without a key.
- The popup always shows a "Settings" link to the options page.

## Extension surfaces

- The popup and options pages use React. The content script is plain TypeScript and adds no UI framework to host pages.
- Permissions: `storage` and the host permission `https://openrouter.ai/*`. Later Specs extend the permissions and the content script's `matches`.

## UI text

All extension UI text is English and lives in `utils/messages.ts`, including the extension name and description in the manifest and the page titles.
