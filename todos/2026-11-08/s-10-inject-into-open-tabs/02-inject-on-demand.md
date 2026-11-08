Status: completed
# 02: Popup and `Alt+A` inject the content script into a tab that has none

**What to build:** When the popup opens, the popup's translate button is clicked, or `Alt+A` is pressed, and the active tab's content script does not answer, the extension injects the content script into that tab and tries again, so a tab opened before the extension was installed, updated, or reloaded works without a page reload. The popup then shows its normal controls (translate button, site rule control) and `Alt+A` translates the page. On an `always` site the injected script translates on start, and `Alt+A` ends `translated` rather than toggling back. Pages Chrome forbids (`chrome://`, the Web Store) still show "Not available on this page" and nothing else happens there. The only new permissions are `scripting` and `activeTab`, which add no install-time warning.

Follow the Spec's Implementation Decisions exactly:

- **Permissions:** add `scripting` and `activeTab` to the manifest `permissions`; `host_permissions` stay exactly `https://openrouter.ai/*`.
- **Ensure-then-send:** the messaging module's active-tab send (used by the popup status request, the popup toggle, and the background command handler) sends the message; if the tab does not answer (send rejects or the reply is not a valid page status), it injects with `browser.scripting.executeScript({ target: { tabId }, files: ['content-scripts/content.js'] })` and retries once. After an injection, the retry first sends `getPageStatus` (which waits until the page is ready); a toggle is then sent only when the page reports `original`. If injection rejects or the second send fails, the result is unavailable, exactly as today.
- **Concurrency:** one injection per tab at a time within a context: a per-tab in-flight injection promise is reused by concurrent requests from that context. Cross-context races rely on Ticket 01's single live instance.
- **Manifest check:** extend `scripts/check-zip.mjs` to require `scripting` and `activeTab` in `permissions`, `host_permissions` equal to exactly `["https://openrouter.ai/*"]`, and the zip entry `content-scripts/content.js`.
- **Docs:** in `docs/behavior.md`, Toggle and Extension surfaces gain the on-demand injection rule (when it happens, retry once, status-before-toggle after injection, restricted pages unchanged, one injection at a time, reference to the single-live-instance rule from Ticket 01). Rewrite the line "When no content script answers (`chrome://` pages, the Web Store, tabs opened before the extension loaded), nothing happens." since tabs opened before load now work. The Permissions line lists `scripting` and `activeTab` with why each is needed (on-demand injection into the active tab after a user gesture; no install-time warning). Update the code comment in the messaging module that names "tabs opened before install" as unreachable.

**Source:** `specs/2026-11-08/10-inject-into-open-tabs.md` (User Stories 1-5, 8-10; Implementation Decisions: Permissions, Ensure-then-send, Concurrency, No other change, Docs; Testing Decisions: Ensure-then-send, Restricted page, Already present, Concurrency, Manifest, `always` site). Brief: `briefs/2026-11-08/06-translate-tabs-open-before-load.md` (Acceptance 1-3, 5-7; Acceptance 8 is manual after merge).

**Blocked by:** 01 (A newer content script instance takes over the tab and the older one cleans up), so injection can never leave two live instances.

- [x] With WXT's fake browser: first `tabs.sendMessage` rejects, `scripting.executeScript` resolves, second send answers: status and toggle results are the normal ones, and `executeScript` was called once with the active tab id and `files: ['content-scripts/content.js']`.
- [x] Injection rejects (restricted page): the result is unavailable, no second send happens, and the popup shows "Not available on this page".
- [x] First send answers: `executeScript` is not called.
- [x] Two concurrent status requests on a tab with no content script cause exactly one `executeScript` call.
- [x] `Alt+A` on a tab with no content script whose page reports `translated` after injection (an `always` site) sends no toggle and ends `translated`; one that reports `original` gets one toggle and ends `translated`.
- [x] The popup, rendered against a tab with no content script that answers after injection, shows the translate button and site rule control instead of "Not available on this page".
- [x] The manifest has `scripting` and `activeTab` in `permissions` and unchanged `host_permissions`; `pnpm check:zip` enforces this and the `content-scripts/content.js` entry.
- [x] `docs/behavior.md` records the injection rule and the new permissions with their reasons; the old "tabs opened before the extension loaded, nothing happens" wording is gone.

**Validation:**
- `pnpm install` — if `node_modules` is missing.
- `pnpm compile` — type check passes.
- `pnpm test` — new messaging and popup tests for the criteria above pass; the existing suite passes.
- `pnpm check:zip` — passes with the extended checks (permissions, exact host permissions, content script entry).
- `unzip -l .output/*-chrome.zip | grep -q 'content-scripts/content.js'` — the injected file path exists in the built zip.
- `grep -q 'activeTab' docs/behavior.md && grep -q 'scripting' docs/behavior.md && ! grep -q 'tabs opened before the extension loaded), nothing happens' docs/behavior.md` — docs updated.
- Manual (after merge, recorded as untested if not run): with an X post open, reload the extension at `chrome://extensions`, open the popup on that tab: normal controls show and translating works without reloading; press `Alt+A` several times and confirm one set of translations; open the popup on `chrome://extensions` and see "Not available on this page"; confirm Chrome shows no new permission warning on update.

## Validation results

- Dependencies already installed by Ticket 01; no second install needed.
- TDD: unanswered-tab recovery, invalid-status recovery, concurrent injection, and post-injection toggling each failed before their corresponding implementation and passed afterwards. The extended zip checker first rejected the old manifest for missing `scripting` and `activeTab`, then passed after the manifest change.
- Final validation by a separate validator (`result:validate-injection#1`): all commands exited 0.
- `pnpm compile`: passed.
- `pnpm test`: passed (18 files, 345 tests), including popup recovery, command recovery for original/always sites, restricted-page injection rejection, invalid replies, shared injection, and failed-injection cleanup.
- `pnpm check:zip`: passed. The built manifest has exactly `storage`, `scripting`, and `activeTab` permissions and `host_permissions: ["https://openrouter.ai/*"]`.
- `unzip -l .output/*-chrome.zip | grep -q 'content-scripts/content.js'`: passed.
- Both Tickets' behavior-document grep commands: passed.
- Real Chrome/X recovery and permission UI were not run; tracked in backlog `2026-11-08-s-10-inject-into-open-tabs-02`. Cross-reload cleanup is separately tracked in `2026-11-08-s-10-inject-into-open-tabs-01`.
- Pipeline review remains the separate Review Agent stage.

## Review round 1 fixes and revalidation

- Settled accepted page-message channels immediately with `undefined` on invalidation, including when settings or a toggle remain pending; late completion cannot send a second reply or mutate the page.
- TDD: both new `getPageStatus` / `togglePage` invalidation tests failed before the fix and passed afterwards. They exercise the real content entrypoint and WXT context through the browser listener boundary.
- Clarified popup and site-rule control docs to apply unavailable behavior only after injection/retry failure; pinned the toggle injection target and file in its test.
- Reused runtime `PAGE_STATES` and `SITE_RULE_CHOICES` choices and named the built content-script path. The remaining messaging-module Divergent Change smell is tracked as backlog `2026-11-08-s-10-inject-into-open-tabs-03`.
- Revalidation by `result:validate-injection#2`: `pnpm compile`, `pnpm test` (18 files, 347 tests), `pnpm check:zip`, the built-script grep, both Tickets' doc checks, and zip manifest inspection all exited 0.
- Manual Chrome checks remain untested and tracked by the existing backlog records; no claim of real-browser verification.
