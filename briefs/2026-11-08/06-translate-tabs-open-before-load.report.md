# Translate tabs that were open before the extension loaded: report

Brief: `briefs/2026-11-08/06-translate-tabs-open-before-load.md`
Base: `28b6dd4084744822296661dc79b32aa310230150`
Head: `6de036c`
Outcome: done

## Specs

1. `specs/2026-11-08/10-inject-into-open-tabs.md` (Acc 1-8): merged, merge dbd52ce (dev 85625bb), 347 tests; review round 1 fixed 4 findings, round 2 passed. Smells: messaging.ts divergent change (backlog s-10-03), duplicated signal.aborted guards. Untested (backlog s-10-01, -02, -04, -05): cross-reload takeover, X tab / Alt+A / permission UI, one-time upgrade limit, load-time double injection.

## Decisions

- One Spec, about 3 Tickets. (to-spec Process step 3)
- Permissions: `scripting` + `activeTab`. Opening the popup and the keyboard command both grant activeTab for the active tab; neither permission adds an install-time warning. No host permission change. (Brief Scope "limited to on-demand injection", Out of scope "broader host permissions")
- Inject only on demand: ping the active tab; on no answer inject the built content script file and retry once. (Brief Scope 1; Out of scope "inject into every open tab")
- No double content script: WXT's ContentScriptContext invalidates an older instance in the same tab when a new one starts (`stopOldScripts` in node_modules/wxt/dist/utils/content-script-context.mjs). The content script uses `ctx` and, on invalidation, restores the page and removes its listeners and observers. This also cleans up orphaned scripts left by an extension reload. (Brief Scope 3; Acc 4)
- Lint decide 1: after injection, retry sends getPageStatus first and toggles only from `original`, so Alt+A on an `always` site ends translated. (Brief Acc 2)
- Lint decide 2: the pre-Spec content script has no invalidation handler, so one upgrade can leave old translations in already-translated tabs; accepted as a one-time limit, documented, backlog after merge. Sweeping old marks without the old instance's memory cannot guarantee byte-for-byte restore. (Brief Goal; docs restore rule)
- Lint fixes applied: no insertion after invalidation; check-zip extended for permissions and content script file; manual reload check for WXT invalidation across reload. (spec-lint; scripts/check-zip.mjs; utils/page-translator.ts:344-368)
- Lint note, not in Spec: a popup opened while the page is still loading may inject a second script that later invalidates the first; low risk, backlog after merge.

## Acceptance

Checks at 6de036c: `pnpm compile` ok, `pnpm test` 347/347 (18 files), `pnpm check:zip` valid MV3 zip with `content-scripts/content.js` and exact host permissions.

1. pass: unanswered active tab -> `scripting.executeScript` with `content-scripts/content.js` -> status retry (`utils/messaging.ts` sendToActiveTab); popup test shows normal controls after injection.
2. pass: Alt+A injects, checks status after ready, toggles only from `original` (`utils/background.test.ts`, `messaging.test.ts`); real `content.main` translates (`utils/content.test.ts`).
3. pass: injected file is the same entrypoint; reads settings and site rule on start; status waits for ready; hover listeners bound to ctx signal.
4. pass: answered tabs never injected; one in-flight injection per tab per context; WXT `stopOldScripts` invalidates the older instance, which restores and drops listeners; takeover tests show one responder and one translation per paragraph.
5. pass: restricted pages reject injection; popup shows "Not available on this page." with no retry (chrome:// and Web Store cases).
6. manual: built manifest permissions `storage, scripting, activeTab`, host permissions unchanged `https://openrouter.ai/*`; docs list them. Check: install or update the zip in Chrome and confirm no new permission warning.
7. pass: suite 347/347.
8. manual: X post open, reload the extension, open popup on that tab without reloading it: normal controls, translation works; repeat Alt+A, one set of translations. Note: on the first upgrade from the previous build, a tab already translated keeps old translations once (backlog s-10-04), so test with the tab untranslated.

Out of scope: no findings.
