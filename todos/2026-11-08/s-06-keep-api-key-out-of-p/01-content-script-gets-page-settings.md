Status: completed
# 01: The content script gets page settings from the background, never the API key

**What to build:** Open pages keep working exactly as before (toggle, hover, site rules on load, key gate, live display/style changes), but the content script no longer reads `chrome.storage` and never holds the API key. It receives **page settings** from the background: every setting except `apiKey`, plus a `hasApiKey` flag. Settings changes saved in the popup or options page (display mode, style, hover switch and modifier, site rules, target language, model, key set or cleared) are pushed by the background to every open tab at once.

Follow the Spec's Implementation Decisions exactly:

- **Prefactor first — settings module split:** a storage-free settings module holds the types, constants, `DEFAULT_SETTINGS`, `siteRuleFor`, `hasApiKey`, `PageSettings`, and `toPageSettings(settings)`. The existing storage-backed settings module keeps `getSettings`, `saveSettings`, `saveSiteRule`, `watchSettings` and re-exports the pure parts, so popup and options code is unchanged. The page translator and every module the content script imports use only the storage-free module.
- **Page translator** takes `getSettings`/`watchSettings`-shaped dependencies that yield `PageSettings`; its key gate reads `hasApiKey` instead of checking a key string. Its behavior and its injected-dependency design stay as they are.
- **Settings channel (messaging module):** content → background `getPageSettings`, answered with `toPageSettings(await getSettings())`; background → every tab `pageSettingsChanged` carrying `PageSettings`, sent from the background's settings watcher via `tabs.query({})` + `tabs.sendMessage`, ignoring per-tab rejections. The responder and the broadcaster take the settings reader and watcher as injected dependencies (like `listenForTranslateRequests(service)`); the background entry point passes `getSettings` and `watchSettings`. The messaging module never imports storage. No new permission.
- **Content adapter:** `getPageSettings` counts as unanswered when `sendMessage` rejects or the reply is not a valid `PageSettings`; retry once, then reject. The page translator's existing rejected-read handling then applies: site rule falls back to `default`, toggle and hover send nothing.
- **Static guard:** an import-graph test from the content script entry point that follows value imports (ignoring `import type`) and fails on any value import of `storage` from `#imports`, `wxt/utils/storage`, `@wxt-dev/storage`, or of the storage-backed settings module.
- **Docs:** `docs/behavior.md` gains a "Settings access" section stating that the content script receives `PageSettings` only and never the key, and that live changes are pushed by the background; the "API key gate" and "Settings" sections are updated to match (the key gate in pages reads `hasApiKey`). Ticket 02 adds the storage-restriction and accepted-risk lines to the same section.

**Source:** `specs/2026-11-08/06-keep-api-key-out-of-pages.md` (User Stories 1, 3–11, 14; Implementation Decisions: Settings module split, Page settings type, Settings channel, No content-script storage use, Docs; Testing Decisions: Settings module, Messaging, Page translator, Static guard). Brief: `briefs/2026-11-08/02-keep-api-key-out-of-pages.md` (Acceptance 1, 3, 4, 6).

**Blocked by:** None (can start immediately).

- [x] `toPageSettings` returns an object with no `apiKey` property; `hasApiKey` is `false` for empty and whitespace-only keys and `true` for a real key.
- [x] With WXT's fake browser, a `getPageSettings` message is answered with `PageSettings` containing no `apiKey` and the correct `hasApiKey`.
- [x] Saving settings makes the background send `pageSettingsChanged` without `apiKey` to every tab returned by `tabs.query({})`; a tab whose `sendMessage` rejects does not stop the others.
- [x] The existing page-translator suite (toggle, hover, site rules, key gate, live display changes) runs on page-settings dependencies and passes unchanged in what it asserts.
- [x] With `hasApiKey: false`, toggle and hover send nothing.
- [x] A `getPageSettings` unanswered twice (rejected, or an invalid reply) makes the adapter reject; the page then sends nothing on toggle and follows the `default` site rule.
- [x] The import-graph guard test passes for the content script entry point and fails if a storage value import is added to its graph.
- [x] Popup and options code compiles and their tests pass without changes to their imports.
- [x] `docs/behavior.md` has a "Settings access" section covering page settings and live push; "API key gate" and "Settings" match.

**Validation:**
- `pnpm install` — the worktree has no `node_modules` yet.
- `pnpm compile` — type check passes.
- `pnpm test` — new settings, messaging, page-translator, and import-graph tests (each criterion above, asserting what reaches the content script and what the background sends) pass, plus all existing tests.
- `grep -q 'Settings access' docs/behavior.md && grep -q 'hasApiKey' docs/behavior.md` — behavior doc records the rule.
- `pnpm check:zip` — the extension still builds and zips.

## Validation results

- `pnpm install`: passed; dependencies installed and WXT types prepared.
- Prefactor: settings storage split passed `pnpm compile` and the existing settings, messaging, and page-translator suites (114 tests).
- TDD: observed red before green for page-settings conversion, request/reply, broadcasting, invalid/unanswered retries, watch/unsubscribe, page key gating/fallback, the content import guard, and background channel wiring.
- `pnpm compile`: passed.
- `pnpm test`: 268 tests passed across 15 files.
- Behavior-document grep checks: passed.
- `pnpm check:zip`: passed; Manifest V3 ZIP validated. Initial failure from a top-level background test entrypoint was resolved with Firstmate approval by moving the test to `utils/background.test.ts`.
- Independent validation evidence: `result:validate-ticket-01#2` (replaces the initial failed ZIP result).
