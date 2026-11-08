Status: completed
# 01: A newer content script instance takes over the tab and the older one cleans up

**What to build:** When a second content script instance starts in a tab (a later injection, or a new build replacing an orphaned script after an extension reload), the older instance is invalidated and leaves no trace: it restores the page exactly as restore does (every translation, error, spinner, wrapper, attribute, and stylesheet it inserted is removed), stops its observers and timers, and removes its runtime message, settings-push, keyboard, and pointer listeners. Work it still has in flight (a toggle waiting on settings, the `always` start, a hover request, a pending batch reply) starts nothing and inserts nothing afterwards. The tab ends with exactly one live instance and one set of translations. Nothing about translation, settings, or the popup changes for a tab with a single instance.

Follow the Spec's **Single live instance** and **One-time upgrade limit** decisions:

- The content script's `main` takes WXT's `ContentScriptContext` (`main(ctx)`) and ties its whole lifetime to it: invalidation (`ctx.onInvalidated`, or the context's abort signal) is the one teardown path. The page translator already accepts an abort signal for hover listeners and the settings watcher; extend that teardown so it also restores the page and makes in-flight work inert, and make the page-message listener removable on the same signal.
- The content script stays plain TypeScript (no UI framework).
- **Docs:** in `docs/behavior.md`, record the single-live-instance rule: a newer instance invalidates the older one, which restores the page and detaches every listener, observer, and timer, and in-flight work inserts nothing later. Record the one-time upgrade limit: a tab translated by the version shipped before this change keeps its old translations and listeners once after updating to this version, until the tab is reloaded; later updates clean up on their own.

**Source:** `specs/2026-11-08/10-inject-into-open-tabs.md` (User Stories 6, 7; Implementation Decisions: Single live instance, One-time upgrade limit, No other change; Testing Decisions: Single instance, Invalidation during in-flight work). Brief: `briefs/2026-11-08/06-translate-tabs-open-before-load.md` (Scope: never two content scripts; Acceptance 4).

**Blocked by:** None (can start immediately).

- [x] Starting the content script's main twice in one jsdom document (simulating WXT invalidating the first context when the second starts) leaves one live translator: after toggling through the page-message channel, each paragraph has exactly one translation.
- [x] After invalidation, the old instance no longer answers `getPageStatus` / `togglePage` messages, ignores settings pushes, and a held hover modifier over a paragraph sends no request from it.
- [x] Invalidating an instance whose page is translated restores `body.innerHTML` byte-for-byte to its pre-translation value and removes the inserted stylesheet.
- [x] Invalidating while a toggle awaits settings, while the `always` start is pending, or while a batch reply is pending leaves the page byte-for-byte restored, and nothing is inserted when the pending work settles.
- [x] A single instance behaves exactly as before: the existing page-translator, messaging, and content-import tests pass unchanged (or with only signal-wiring changes).
- [x] `docs/behavior.md` states the single-live-instance rule and the one-time upgrade limit.

**Validation:**
- `pnpm install` — the worktree has no `node_modules` yet.
- `pnpm compile` — type check passes with `main(ctx)`.
- `pnpm test` — new tests for the two-instance, invalidation-restore, listener-detach, and in-flight-invalidation criteria above pass; the existing suite passes.
- `pnpm check:zip` — the bundle still builds and packages.
- `grep -qi 'invalidat' docs/behavior.md && grep -qi 'reload' docs/behavior.md` — behavior doc records the rule and the upgrade limit.
- Manual (after merge, recorded as untested if not run): translate a tab, reload the extension at `chrome://extensions`, open the popup on that tab (after Ticket 02 lands): old translations disappear and translating yields one set. jsdom cannot exercise WXT's cross-reload invalidation.

## Validation results

- `pnpm install`: passed; dependencies installed and WXT types prepared.
- TDD: the invalidation-restore test failed against the original entrypoint, the listener-detach test failed with the old page listener, and the pending-toggle test failed before the post-await abort guard. Each passed after its minimal implementation.
- `pnpm compile`: passed.
- `pnpm test`: passed (18 files, 329 tests), including real WXT context replacement, exact DOM restore, disconnected observers, listener teardown, pending initial/always settings, pending toggles, and late successful/failed batch replies.
- `pnpm check:zip`: passed; production Manifest V3 zip built.
- `grep -qi 'invalidat' docs/behavior.md && grep -qi 'reload' docs/behavior.md`: passed.
- Real Chrome cross-reload takeover not run; tracked as backlog `2026-11-08-s-10-inject-into-open-tabs-01`.
- Pipeline review remains the separate Review Agent stage after all Tickets are implemented.

## Review round 1 fixes and revalidation

- Settled accepted page-message channels immediately with `undefined` on invalidation, including when settings or a toggle remain pending; late completion cannot send a second reply or mutate the page.
- TDD: both new `getPageStatus` / `togglePage` invalidation tests failed before the fix and passed afterwards. They exercise the real content entrypoint and WXT context through the browser listener boundary.
- Clarified popup and site-rule control docs to apply unavailable behavior only after injection/retry failure; pinned the toggle injection target and file in its test.
- Reused runtime `PAGE_STATES` and `SITE_RULE_CHOICES` choices and named the built content-script path. The remaining messaging-module Divergent Change smell is tracked as backlog `2026-11-08-s-10-inject-into-open-tabs-03`.
- Revalidation by `result:validate-injection#2`: `pnpm compile`, `pnpm test` (18 files, 347 tests), `pnpm check:zip`, the built-script grep, both Tickets' doc checks, and zip manifest inspection all exited 0.
- Manual Chrome checks remain untested and tracked by the existing backlog records; no claim of real-browser verification.
