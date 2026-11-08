Status: completed
# 02: Restrict extension storage to trusted contexts on every background start

**What to build:** Every time the background service worker starts, it restricts `chrome.storage.local` to the extension's trusted contexts (background, popup, options), so a content script calling `chrome.storage.local.get` fails or gets nothing. Translation keeps working because, after Ticket 01, the content script reads nothing from storage.

Per the Spec: the background calls `browser.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` (from `wxt/browser`) as the first statement inside `defineBackground`'s main function, not at module top level (WXT imports entry points at build time and a top-level `browser.*` call breaks `pnpm build`). A rejection is logged to the background console and does not stop the rest of the background from starting.

`docs/behavior.md` "Settings access" section gains: storage is readable only by background, popup, and options (restricted on every background start); the key is stored unencrypted in the local Chrome profile, an accepted risk for a client-only extension, mitigated by the OpenRouter credit-limit note on the options page. The "Settings" section's storage line is updated to match.

**Source:** `specs/2026-11-08/06-keep-api-key-out-of-pages.md` (User Stories 2, 14; Implementation Decisions: Storage restriction, Docs; Testing Decisions: Background). Brief: `briefs/2026-11-08/02-keep-api-key-out-of-pages.md` (Acceptance 2, 6, 7).

**Blocked by:** 01 (the content script must stop reading storage before storage is closed to it).

- [x] A test spies on `browser.storage.local.setAccessLevel` with `vi.spyOn` (WXT's fake browser does not implement it), calls the background default export's `main()`, and sees one call with `{ accessLevel: 'TRUSTED_CONTEXTS' }` before the other listeners are registered.
- [x] When `setAccessLevel` rejects, the error is logged and the translate-request listener and command listener are still registered.
- [x] `pnpm build` still succeeds (no top-level `browser.*` call).
- [x] `docs/behavior.md` states the trusted-contexts rule and the accepted unencrypted local-storage risk.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — new background test (both criteria above) passes, plus all existing tests.
- `grep -q 'TRUSTED_CONTEXTS\|trusted contexts' docs/behavior.md && grep -qi 'unencrypted' docs/behavior.md` — behavior doc records the rule and the risk.
- `pnpm check:zip` — the extension builds and zips.

## Validation results

- TDD: restriction-order test failed before the first startup statement was added, then passed. Rejection/logging test failed before the catch handler, then passed.
- `pnpm compile`: passed.
- `pnpm test`: 270 tests passed across 15 files.
- `pnpm build`: Chrome Manifest V3 build passed; no build-time browser API call.
- Behavior-document grep checks: passed.
- `pnpm check:zip`: passed; Manifest V3 ZIP validated.
- Independent validation evidence: `result:validate-ticket-01#3`.
- Real Chrome manual checks have not been run; tracked as `2026-11-08-s-06-keep-api-key-out-of-p-01` in `backlog/backlog.jsonl` (backlog commit `9187601`).
- Manual (after merge, recorded as untested if not run): in real Chrome with the unpacked build, in a page's DevTools select the extension's content-script context, run `chrome.storage.local.get(null)` and see it fail or return nothing; confirm toggle, hover, and a popup style change still work on an open page.
