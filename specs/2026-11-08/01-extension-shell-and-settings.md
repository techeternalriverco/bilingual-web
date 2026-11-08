Status: ready_for_planning
# Extension shell, settings, and build zip

Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`

## Problem Statement

Lester and his friends have no bilingual-web extension to install yet. Before any page can be translated, each person needs to load the extension unpacked from a zip, enter their own OpenRouter API key, pick a model and a target language, and be told clearly when no key is set.

## Solution

A Chrome Manifest V3 extension built with WXT and TypeScript. One documented build command produces a zip that loads via "Load unpacked". The options page (React) stores the user's OpenRouter API key, a model chosen from a searchable dropdown fed by OpenRouter's model list (default `openai/gpt-6-luna`), and a target language (default zh-TW). The popup (React) shows a "set your API key" prompt with a link to the options page whenever no key is saved, and offers no translate action until one is.

## User Stories

1. As a friend of Lester, I want to run one documented build command and get a zip, so that I can install the extension without a store listing.
2. As a user, I want the unzipped build to load via "Load unpacked" without manifest errors, so that installation just works.
3. As a user, I want an options page where I paste my OpenRouter API key, so that translations are billed to my own account.
4. As a user, I want my saved key to survive a browser restart, so that I enter it once.
5. As a user, I want the key kept only in `chrome.storage.local` on my machine, so that no third party sees it.
6. As a user, I want a model dropdown filled from OpenRouter's model list, so that I can pick any model OpenRouter offers.
7. As a user, I want to type into the model dropdown to filter the list, so that I can find a model among hundreds.
8. As a user, I want the model to default to `openai/gpt-6-luna`, so that it works without choosing.
9. As a user, I want my chosen model to persist, so that I don't pick it again.
10. As a user, I want the model dropdown to stay usable (showing the saved or default model) when the model list fails to load, so that a network hiccup doesn't lose my setting.
11. As a user, I want the target language to default to zh-TW, so that Lester's friends get Taiwan-usage Chinese out of the box.
12. As a user, I want to change the target language on the options page, so that I can translate into another language.
13. As a user, I want the popup to tell me when no API key is saved and link to the options page, so that I know what to do first.
14. As a user, I want no translation request sent while no key is saved, so that nothing fails silently.
15. As a user, I want the popup to have a link to the options page at all times, so that I can change settings quickly.
16. As a developer, I want one typed settings module shared by popup, options, background, and content script, so that every part reads the same defaults.

## Implementation Decisions

- Toolchain: WXT with TypeScript, pnpm as the package manager, React for popup and options entrypoints only. The content script entrypoint exists but adds no UI framework to host pages.
- Build: `pnpm zip` (WXT's zip command) produces the distributable zip; `pnpm build` produces the unpacked directory. The README documents both, plus the "Load unpacked" steps.
- Settings module: one typed module owns the settings schema, defaults, read, write, and change subscription on `chrome.storage.local`. Fields in this Spec: `apiKey` (string, default empty), `model` (string, default `openai/gpt-6-luna`), `targetLanguage` (BCP 47 code, default `zh-TW`). Later Specs add fields to the same module.
- Target language choices: a fixed list of common codes (at least zh-TW, zh-CN, en, ja, ko, es, fr, de), shown with human-readable names.
- Model list: fetched from OpenRouter's public models endpoint by the options page. The dropdown filters on model id and name by case-insensitive substring. If the fetch fails, the dropdown shows the saved model and an inline note that the list could not load.
- API key gate: a single "has API key" check in the settings module. The popup renders the no-key prompt from it. Later Specs' translate paths call the same check before any request.
- Permissions: `storage`, plus host permission for `https://openrouter.ai/*` so the background can call OpenRouter in later Specs. Later Specs extend this list and the content-script `matches`.
- UI copy: all extension UI text is English and lives in one messages module that later Specs extend. This Spec's strings: no-key prompt "Set your OpenRouter API key to start translating." with link text "Open settings"; options link "Settings"; model list failure note "Couldn't load the model list. Your saved model is kept."
- Repo hygiene: `.gitignore` gains `.output/` and `.wxt/` (WXT build output).
- Behavior doc: this Spec creates `docs/behavior.md`, the one doc that owns lasting product rules: the settings schema and defaults. Later Specs update it in the same change when they add rules (AGENTS.md: rules live in `docs/`).

## Testing Decisions

- Good tests exercise external behavior: what the settings module returns and persists, what the popup and options pages render and save. They do not assert internal state or component structure.
- Settings module: unit tests with Vitest against WXT's fake browser storage (`wxt/testing`), covering defaults, persistence, and the has-key check.
- Options and popup: React Testing Library tests with a stubbed `fetch` for the model list, covering search filtering, the default model, fetch-failure fallback, saving the key, and the popup's no-key prompt and link.
- Build: a check that `pnpm zip` succeeds and the zip contains a valid `manifest.json` with `manifest_version: 3`.
- Prior art: none; this Spec sets up the test stack (Vitest, jsdom, React Testing Library).
- Manual checks after merge: load the unzipped build in Chrome via "Load unpacked"; save a key, restart Chrome, confirm it is still there.

## Out of Scope

- Any page translation, triggers, display modes, caching, hover translation, and site rules: covered by `specs/2026-11-08/02-page-translation-toggle.md` through `specs/2026-11-08/05-hover-and-site-rules.md`.
- Everything the Brief lists as Out of scope (other providers, backends, other browsers, store publishing, custom prompts).
