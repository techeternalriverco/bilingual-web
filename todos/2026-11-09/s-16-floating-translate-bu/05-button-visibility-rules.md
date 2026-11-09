Status: completed
# 05: The floating button follows the setting, `never` site rules, and fullscreen

**What to build:** The floating button exists only while the `floatingButtonEnabled` setting is on, the site rule in effect is not `never`, and the document is not in fullscreen. Turning the setting off in the popup or the options page removes the button from every open tab with no reload, and turning it on brings it back. Entering fullscreen hides it; leaving fullscreen restores it.

Follow the Spec's Implementation Decisions exactly:

- **Visibility**: the host exists only while `floatingButtonEnabled` is true in the latest page settings, `translator.getSiteRule()` after `translator.ready` is not `never`, and `!document.fullscreenElement` (jsdom `undefined`, Chrome `null`). Settings pushes add or remove it live; `fullscreenchange` hides and restores it. Before the first settings read resolves it is not shown; when settings cannot be read it is not shown.
- **Lifetime**: the `fullscreenchange` listener detaches on `signal` abort.
- **Docs**: the "Floating button" section in `docs/behavior.md` covers the setting, `never`, and fullscreen; Site rules' `never` bullet adds that no floating button is shown.

**Source:** `specs/2026-11-09/16-floating-translate-button.md` (User Stories 16, 20, 23; Implementation Decisions: Visibility, Lifetime (`fullscreenchange`), Docs (`never`, fullscreen, Site rules); Testing Decisions: `never`, Setting, Fullscreen). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 7, 9, 13, 15).

**Blocked by:** 01: The floating button setting can be changed in the options page and the popup; 03: A floating button on the page toggles translation and shows a badge.

- [x] On a site whose rule in effect is `never`, no host is mounted.
- [x] A settings push with `floatingButtonEnabled: false` removes the host; `true` brings it back; never-saved settings show it.
- [x] No host is shown before the first settings read resolves, or when it fails.
- [x] With `document.fullscreenElement` stubbed and `fullscreenchange` dispatched, the host is removed; clearing it and dispatching again restores it.
- [x] After abort, `fullscreenchange` and settings pushes no longer mount a host.
- [x] `docs/behavior.md` documents the setting, `never`, and fullscreen rules for the button.

**Validation results:** `pnpm compile` passed; floating-button/content suite passed (23 tests); `pnpm test` passed (446 tests); fullscreen documentation grep passed. TDD seams: the specified floating-button interface and content settings-push channel; visibility switch, effective never rule, and fullscreen were each red before implementation. Deferred/failed/stale settings reads and post-abort events are covered. Chrome fullscreen video and cross-tab live switching are deferred until after merge and recorded in the backlog before handoff.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/floating-button.test.ts utils/content.test.ts` — `never`, setting push, settings-read, and fullscreen tests pass in jsdom (`fullscreenElement` stubbed with `Object.defineProperty`).
- `pnpm test` — the full suite passes.
- `grep -n -i "fullscreen" docs/behavior.md` — the fullscreen rule is present.
- Manual (after merge, recorded as untested if not done): in Chrome, the button hides during fullscreen video, and toggling the setting in the popup removes and restores it in another open tab.
