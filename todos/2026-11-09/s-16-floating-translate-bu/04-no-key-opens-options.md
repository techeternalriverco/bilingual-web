Status: completed
# 04: With no API key, the floating button opens the options page

**What to build:** With no API key set, the floating button still shows. Its tooltip reads "Set your OpenRouter API key to start translating." and clicking it opens the extension's options page and sends no translation request. Because content scripts cannot open the options page, the content script sends `{ type: 'openOptionsPage' }` and the background answers by calling `browser.runtime.openOptionsPage()`.

Follow the Spec's Implementation Decisions exactly:

- **Click**: with `hasApiKey` false, a click calls `openOptions()` and never `translator.toggle()`.
- **Opening options**: a new `openOptionsPage` message; a background listener in `utils/messaging.ts`, registered in `entrypoints/background.ts`, calls `browser.runtime.openOptionsPage()`. The content script's `openOptions` dep sends the message, replacing Ticket 03's placeholder.
- **Accessibility**: `title` is "Set your OpenRouter API key to start translating." with no key; it updates live when a settings push changes `hasApiKey`. Copy lives in `utils/messages.ts`.
- **Docs**: the "Floating button" section in `docs/behavior.md` describes the no-key behaviour and tooltip; API key gate notes the button opens options with no key; Settings access lists the `openOptionsPage` message.

**Source:** `specs/2026-11-09/16-floating-translate-button.md` (User Stories 14, 15; Implementation Decisions: Click (no key), Opening options, Accessibility (no-key title), Docs (no-key, API key gate, Settings access message); Testing Decisions: No key, Messaging (background `openOptionsPage` listener)). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 8, 15).

**Blocked by:** 03: A floating button on the page toggles translation and shows a badge.

- [x] With no key, the button shows and its `title` is "Set your OpenRouter API key to start translating."
- [x] With no key, a click calls `openOptions` and the translate stub is never called.
- [x] A settings push that adds a key switches the button to toggling and its normal `title`.
- [x] The background `openOptionsPage` listener calls `browser.runtime.openOptionsPage`.
- [x] `docs/behavior.md` describes the no-key behaviour in the Floating button section, API key gate, and Settings access.

**Validation results:** `pnpm compile` passed; targeted floating-button/messaging/background suite passed (57 tests); `pnpm test` passed (438 tests); `openOptionsPage` documentation grep passed. TDD seams: no-key button action and live key state, runtime message adapter, and background entrypoint, each observed red before implementation. Real Chrome setup-page opening is deferred until after merge and recorded in the backlog before handoff.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/floating-button.test.ts utils/messaging.test.ts utils/background.test.ts` — no-key click, title, and background listener tests pass on the WXT fake browser.
- `pnpm test` — the full suite passes.
- `grep -n "openOptionsPage" docs/behavior.md` — the message is documented.
- Manual (after merge, recorded as untested if not done): in Chrome with no key, clicking the button opens the options page.
