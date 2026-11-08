Status: ready_for_planning
# Page translation toggle

Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`

Depends on:
- `specs/2026-11-08/01-extension-shell-and-settings.md`: the WXT project, the settings module (API key, model, target language, has-key check), the messages module, `docs/behavior.md`, and the popup.

## Problem Statement

With the extension installed and a key saved, Lester still cannot read a foreign-language page bilingually. He needs one action that puts a zh-TW translation under each paragraph and a second action that puts the page back exactly as it was.

## Solution

Pressing `Alt+A` or the popup's translate button translates the page: the content script finds paragraphs, skips the ones that must never be translated or are already in the target language, and sends the rest to OpenRouter through the background service worker in batches. Each translation is inserted directly under its original paragraph. Pressing the shortcut or button again removes every inserted translation and leaves the original DOM text unchanged.

## User Stories

1. As a reader, I want to press `Alt+A` to translate the page I'm on, so that I don't have to open the popup.
2. As a reader, I want to rebind the shortcut at `chrome://extensions/shortcuts`, so that it doesn't clash with a site's own shortcuts.
3. As a reader, I want a translate button in the popup, so that I can translate without remembering a shortcut.
4. As a reader, I want each translation directly under its original paragraph, so that I can read both side by side.
5. As a reader, I want pressing the shortcut or button again to remove every translation, so that I get the original page back.
6. As a reader, I want the original page text untouched after restoring, so that copying and reading are not affected.
7. As a reader, I want the popup button to show whether it will translate or restore, so that I know what it will do.
8. As a reader, I want code, `pre`, `.notranslate`, `[translate="no"]`, form fields, and editable regions left alone, so that code samples and inputs are not mangled.
9. As a reader, I want paragraphs already in my target language skipped, so that I don't pay to translate Chinese into Chinese.
10. As a reader, I want the source language detected automatically, so that I never pick it.
11. As a reader, I want translations in Taiwan usage, so that the wording reads naturally to me.
12. As a reader, I want the page title passed to the model as context, so that ambiguous terms are translated in context.
13. As a user paying per token, I want several paragraphs sent per request, so that I pay less overhead.
14. As a user, I want no more than 4 requests in flight at once, so that I don't hit rate limits.
15. As a user without a saved key, I want the shortcut to do nothing and send no request, so that nothing is sent without my key.
16. As a reader, I want the whole page considered, not a guessed "main content", so that nothing is silently skipped.

## Implementation Decisions

- Modules:
  - **Paragraph collector** (content script, pure TypeScript): walks `document.body` only (never `<head>`, so the page title is never translated) and returns translatable paragraph elements. A paragraph is an element from the fixed block tag list `p, li, h1, h2, h3, h4, h5, h6, blockquote, dd, dt, td, th, figcaption, div` whose own text (text nodes and inline descendants, excluding nested block-tag children) is non-empty after trimming. Using a tag list, not computed `display`, keeps jsdom tests deterministic. Excluded: anything inside `code`, `pre`, `script`, `style`, `.notranslate`, `[translate="no"]`, `input`, `textarea`, `select`, `[contenteditable]` (any value except `false`), and the extension's own inserted nodes.
  - **Language check**: an injectable detector interface. The default uses `chrome.i18n.detectLanguage`; a paragraph is skipped when the detected language matches the target language. General rule: compare primary language subtags (`en-US` matches `en`). Chinese special cases: zh-TW matches `zh-TW`/`zh-Hant`; zh-CN matches `zh`/`zh-CN`/`zh-Hans`. When detection is unreliable, the paragraph is translated.
  - **Translation controller** (content script): owns the page's translated/original state, appends one translation element as the paragraph's last child (a block-display element marked with an extension-owned attribute, so it renders under the original text and stays valid inside `li`, `td`, and headings), and on restore removes every element it inserted. It never edits the original paragraph's text nodes or attributes. Paragraph ids and per-paragraph state live in a `Map`/`WeakMap`, never in the DOM, so restore leaves the original markup byte-for-byte unchanged. For a nested paragraph, the outer element's translation covers only its own text.
  - **Batcher**: groups pending paragraphs into batches of at most 20 paragraphs and at most 2,000 characters of source text; a single paragraph longer than 2,000 characters is sent alone.
  - **Translation service** (background service worker): receives batches over runtime messaging, runs at most 4 OpenRouter requests at once across all tabs (a shared concurrency limiter), and returns translations keyed by paragraph id. Content scripts do not call OpenRouter directly.
  - **OpenRouter client**: calls the chat completions endpoint with the saved key and model.
- Prompt: one fixed system prompt. It names the target language; for zh-TW it asks for Traditional Chinese in Taiwan usage (Taiwan vocabulary and punctuation). It includes the page title as context. The paragraphs go in as a numbered JSON array and the model must return a JSON array of the same length; a length mismatch fails that batch.
- Content script: declared on `http://*/*` and `https://*/*` at `document_idle`; the manifest is updated accordingly.
- Triggers: a WXT `commands` entry with suggested key `Alt+A` sends a toggle to the active tab's content script; the popup's translate/restore button sends the same toggle and reads the current state from the content script to label itself. When no content script answers (`chrome://` pages, the Web Store, tabs opened before the extension loaded), the popup shows translate as disabled with the note "Not available on this page." and Alt+A does nothing. New strings go in the messages module: "Translate page", "Show original", "Not available on this page."
- Key gate: the toggle checks the settings module's has-key check first; with no key it does nothing and sends no request.
- `docs/behavior.md` gains: the paragraph definition and exclusion list, the target-language skip rule, batch limits (20 paragraphs / 2,000 characters), the concurrency limit (4), and the prompt's requirements.
- This Spec translates every collected paragraph at once when toggled. Viewport gating, dynamic content, and caching come in `specs/2026-11-08/03-lazy-dynamic-and-cache.md`. Errors on a failed batch are left untranslated here; inline errors with Retry come in `specs/2026-11-08/04-display-modes-and-errors.md`.

## Testing Decisions

- Good tests drive the content script from the outside: a jsdom page in, a stubbed translation service or stubbed `fetch` behind it, and assertions on the resulting DOM and on requests sent.
- Paragraph collector: fixture pages covering each exclusion and nested blocks.
- Language check: tests with a fake detector for target-language skip and unreliable detection.
- Translation controller: toggle inserts one translation under each paragraph; toggling again restores `innerHTML` of the original page byte-for-byte.
- Batcher: limits of 20 paragraphs and 2,000 characters, and the oversized-paragraph case.
- Translation service: with a stubbed `fetch` that never resolves, at most 4 requests start; the request body contains the page title and Taiwan-usage instruction; a JSON length mismatch fails the batch.
- Key gate: with no key, toggle sends no request.
- Prior art: the Vitest and jsdom setup from `specs/2026-11-08/01-extension-shell-and-settings.md`.
- Manual checks after merge: on a live English article with a real key, press `Alt+A`, read the translations, press again, confirm the page is restored, and confirm the translations read naturally in Taiwan usage (Brief Acceptance 15).

## Out of Scope

- Viewport gating, infinite scroll and SPA content, and the persistent cache: `specs/2026-11-08/03-lazy-dynamic-and-cache.md`.
- Translation-only mode, styles, inline errors with Retry: `specs/2026-11-08/04-display-modes-and-errors.md`.
- Hover translation and per-site rules: `specs/2026-11-08/05-hover-and-site-rules.md`.
- Main-content detection, custom prompts, and the rest of the Brief's Out of scope.
