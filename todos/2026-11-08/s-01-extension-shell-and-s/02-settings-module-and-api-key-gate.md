Status: completed
# 02: Settings module, API key entry, and no-key popup prompt

**What to build:** A user opens the options page, pastes their OpenRouter API key, saves it, and it is still there after a browser restart because it lives in `chrome.storage.local`. Until a key is saved, the popup shows "Set your OpenRouter API key to start translating." with an "Open settings" link to the options page and offers no translate action. One typed settings module, shared by popup, options, background, and content script, owns the full settings schema for this Spec, its defaults, read, write, change subscription, and the single "has API key" check. `docs/behavior.md` is created and records the settings schema and defaults.

**Source:** `specs/2026-11-08/01-extension-shell-and-settings.md` (User Stories 3, 4, 5, 11, 13, 14, 16; Implementation Decisions: Settings module, API key gate, UI copy, Behavior doc; Testing Decisions: Settings module, Options and popup). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`.

**Blocked by:** 01 (Extension scaffold and build zip).

- [x] The settings module defines `apiKey` (string, default empty), `model` (string, default `openai/gpt-6-luna`), and `targetLanguage` (BCP 47 code, default `zh-TW`), stored in `chrome.storage.local` only.
- [x] Reading with nothing stored returns the defaults; a written value is returned by a later read; subscribers are notified of changes (Vitest against `wxt/testing` fake browser storage).
- [x] The "has API key" check returns false for an empty or whitespace-only key and true once a key is saved.
- [x] The options page has an API key field; saving persists the key, and reopening the page shows it saved (React Testing Library test).
- [x] With no key saved, the popup shows the no-key prompt and an "Open settings" link to the options page, and renders no translate action; with a key saved, the prompt is absent (React Testing Library test).
- [x] The no-key prompt and link text live in the messages module with the exact Spec copy.
- [x] `docs/behavior.md` exists and states the settings schema, defaults, and storage location.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — settings module tests (defaults, persistence, change subscription, has-key check), options key-save test, and popup no-key prompt tests pass.
- `pnpm zip && unzip -p .output/*-chrome.zip manifest.json | jq -e '.manifest_version == 3'` — build still produces a valid zip.
- `test -f docs/behavior.md && grep -q 'openai/gpt-6-luna' docs/behavior.md && grep -q 'zh-TW' docs/behavior.md` — behavior doc records the defaults.
- Manual (after merge, recorded as untested if not run): save a key in the loaded extension, restart Chrome, confirm it is still there.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 13 passed (settings defaults, persistence, merge, change subscription, unsubscribe, has-key check ×3; options key save and reopen; popup Settings link, no-key prompt, no translate action, prompt absent with a key).
- `pnpm zip && unzip -p ... | jq -e '.manifest_version == 3'` — `true`.
- `test -f docs/behavior.md && grep ...` — passed.
- Manual key persistence across a Chrome restart — not run by the agent (untested; recorded for after merge).
