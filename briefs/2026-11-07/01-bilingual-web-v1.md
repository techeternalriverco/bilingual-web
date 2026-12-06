# bilingual-web v1: bilingual webpage translation in Chrome

## Goal

A Chrome extension that translates the web page you are reading into Traditional Chinese (zh-TW). Each translation sits directly under its original paragraph, or replaces it in translation-only mode. Translations come from an LLM on OpenRouter, paid for with the user's own API key. Lester and a few friends install it unpacked from a zip.

## Why

Lester reads a lot of foreign-language pages and wants immersive bilingual reading like Immersive Translate. He wants it on his own LLM account, with no third-party subscription and no vendor in the middle. Each friend brings their own OpenRouter key, so nobody pays for anyone else and no backend is needed. The default target is zh-TW in Taiwan usage, because that is how Lester and his friends read.

## Scope

- **Browser and stack:** Chrome/Chromium only, Manifest V3, built with WXT and TypeScript. The content script is plain TypeScript and adds no UI framework to host pages. The popup and options pages use React.
- **Target language:** zh-TW by default, changeable on the options page. The source language is detected automatically. Paragraphs already in the target language are not translated.
- **AI provider:** OpenRouter only.
  - Each user enters their own API key on the options page. It is stored in `chrome.storage.local` and requests go straight from the extension to OpenRouter.
  - The model is picked from a searchable dropdown loaded from OpenRouter's model list. The default is `openai/gpt-6-luna`.
- **Display:**
  - Bilingual mode: the translation appears under its original paragraph.
  - Translation-only mode: the translation replaces the original.
  - Three translation styles: none, grey text, dashed underline.
- **Triggers:**
  - The popup button and `Alt+A` toggle between translating the page and restoring the original. The shortcut can be rebound at `chrome://extensions/shortcuts`.
  - Holding a modifier key while hovering a paragraph translates just that paragraph. The default is Shift; Alt or Ctrl can be chosen on the options page.
  - Per-site rules, "always translate this site" and "never translate this site", are set from the popup and applied when a page loads.
- **What gets translated:**
  - The whole page, with no main-content detection.
  - A paragraph is only sent once it enters the viewport.
  - Content added later (infinite scroll, SPA navigation) is picked up and translated on the same terms.
  - Code, `pre`, `.notranslate`, `translate="no"`, form fields, and editable regions are never translated.
- **Requests and cost:**
  - Paragraphs are grouped into batches of about 20 paragraphs or 2,000 characters per request.
  - At most 4 requests run at once.
  - A translation already seen for the same text, model, and target language comes from a local cache that survives a reload, instead of a new request.
- **Prompt:** one fixed prompt that asks for Taiwan usage and passes the page title as context.
- **Errors:**
  - A failed paragraph shows an inline error with a Retry control in place of its translation.
  - With no API key set, the popup says so and links to the options page.
- **Popup contents:** translate/restore, bilingual or translation-only, style, the site's always/never rule, and a link to options.
- **Distribution:** a build command produces a zip that loads as an unpacked extension.

## Out of scope

- Codex or ChatGPT-subscription quota, local proxies, and any provider other than OpenRouter.
- A shared or hosted API key, or any backend or proxy server.
- Firefox, Safari, mobile, and Chrome Web Store publishing.
- Main-content detection, "translate whole page vs. content area", and per-site CSS selector rules or site adapters.
- Custom prompts, glossaries, page-summary context, and an "AI expert" or role setting.
- Selection translation, the floating button, and context-menu entries.
- PDF, EPUB, subtitles, images, input-box translation, and translating the page title itself.
- More than three translation styles, and per-site styles.

## Acceptance

1. Running the documented build command produces a zip that, unzipped, loads in Chrome via "Load unpacked" without manifest errors.
2. With no API key saved, the popup shows a prompt to set one, linking to the options page, and no translation request is sent.
3. On the options page, a saved OpenRouter key persists across browser restarts. The model dropdown lists OpenRouter models, filters by search text, and defaults to `openai/gpt-6-luna`. The target language defaults to zh-TW.
4. On an English article, pressing `Alt+A` or the popup's translate button inserts a zh-TW translation under each visible paragraph. Pressing it again removes every translation and leaves the page's original DOM text unchanged.
5. Paragraphs below the fold are not requested until scrolled into view (network log or code trace).
6. Content appended after translation starts (e.g. an infinite-scroll page) is translated when it enters the viewport.
7. Text inside `code`, `pre`, `.notranslate`, `[translate="no"]`, `input`, `textarea`, and `[contenteditable]` is never sent for translation. Paragraphs already in zh-TW are not sent either.
8. Translation-only mode hides originals and shows translations. Each of the three styles visibly changes the translation's look.
9. With hover translation on, holding Shift over an untranslated paragraph translates only that paragraph. After switching the modifier to Alt on the options page, Shift no longer triggers it and Alt does.
10. Requests carry multiple paragraphs per call, within about 20 paragraphs or 2,000 characters, and no more than 4 are in flight at once (code trace or network log).
11. Reloading a translated page and translating again serves the repeated paragraphs from cache, with no new OpenRouter request for them.
12. The request prompt includes the page title and asks for Taiwan usage (code trace).
13. With an invalid key or a forced network error, affected paragraphs show an inline error with Retry. Retry re-sends only those paragraphs.
14. Marking a site "always translate" makes its pages translate on load. Marking it "never translate" stops the shortcut and auto-translate there. Both rules persist across restarts.
15. Real-world translation on a live site with a real OpenRouter key reads naturally in Taiwan usage (manual).
