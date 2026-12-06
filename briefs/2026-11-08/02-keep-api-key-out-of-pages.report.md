# Keep the OpenRouter API key out of web pages: report

Brief: `briefs/2026-11-08/02-keep-api-key-out-of-pages.md`
Base: `7628df06cc8b93a3b0bbca827b27a29fba2f8797`
Head: `1d10e8d`
Outcome: done

## Specs

1. `specs/2026-11-08/06-keep-api-key-out-of-pages.md` (Acc 1-7): merged (dev 1d10e8d), 271 tests. Smells: isPageSettings hardcodes site-rule values, settings.ts re-export middle man, untyped message literals, unused listenForPageSettings return, messaging holds three channels. Untested (backlog s-06-01): real-Chrome manual checks. Notes: import-graph guard does not see WXT auto-imported storage; resolver skips index.ts; toggle now catches settings read failure.

## Decisions

- One Spec: the work is about 3 Tickets. (to-spec Process step 3)
- `chrome.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` supports `local` (Chrome 102+), per Chrome's StorageArea reference fetched with ctx7. (Brief Scope 1; Acceptance 2)
- Background serves page settings on request and pushes changes to every tab with `tabs.query({})` + `tabs.sendMessage`, waking on storage change. This works without the `tabs` permission and survives service-worker restarts, unlike long-lived ports. (Brief Scope 2-3; Out of scope "permission changes")
- Access level is set inside `defineBackground`'s main on every service-worker start (lint fix 3: top level breaks WXT builds). (Brief Acceptance 2 "on startup")
- Lint fixes 1-2 applied: split settings into a storage-free module and a storage module; background responder/broadcaster take injected readers; exact import-graph guard. (spec-lint; utils/settings.ts:1,48; utils/page-translator.ts:13-19)
- Lint decide 4: unanswered getPageSettings (rejection or invalid reply, after one retry) makes the adapter reject, reusing the translator's existing failure path, so docs' Site rules line stays true. (Brief Goal "work exactly as before"; docs/behavior.md Site rules)
- Spec 06 ask (Ticket 01): `entrypoints/background.test.ts` became a second WXT entrypoint and broke `pnpm check:zip`; approved moving it to `utils/background.test.ts`. Implementation-only. (Brief Acceptance 3 "existing test suite passes"; WXT entrypoint discovery)

## Acceptance

Checks at 1d10e8d: `pnpm compile` ok, `pnpm test` 271/271 (15 files), `pnpm check:zip` valid MV3 zip.

1. pass: page-bound payloads go through `toPageSettings` (`utils/settings-values.ts:54`, `utils/messaging.ts:48`); `isPageSettings` rejects any reply with `apiKey`; built `.output/chrome-mv3/content-scripts/content.js` has no storage usage (`local:settings`, `setAccessLevel`, `defineItem`: 0 hits). Tests assert `not.toHaveProperty('apiKey')`. Guard blind spot to WXT auto-imports recorded as backlog s-06-02.
2. pass: `entrypoints/background.ts:56` calls `browser.storage.local.setAccessLevel({ accessLevel: 'TRUSTED_CONTEXTS' })` on every worker start before listeners (`utils/background.test.ts`). Real Chrome enforcement is checked in 7.
3. pass: full suite passes; toggle, hover, always/never, key gate run on `PageSettings`; failed settings read sends nothing and uses default rule.
4. pass: saves push `pageSettingsChanged` to every tab, including key cleared (`hasApiKey: false`); a rejecting tab does not stop others (`utils/messaging.test.ts`). Site rule still takes effect from next load, as before.
5. pass: note sits right after the key field (`entrypoints/options/ApiKeyField.tsx:31-36`, `App.test.tsx:115`); link `https://openrouter.ai/settings/keys`, new tab, returns 200.
6. pass: `docs/behavior.md` "Settings access" (lines 23-29) states access rules and the accepted local-storage risk.
7. manual: in real Chrome, a page's content-script context: `chrome.storage.local.get(null)` fails or returns nothing; then translate, hover, popup style change, and key set/cleared all work without reload.

Out of scope: no findings.
