Status: completed
# 03: A floating button on the page toggles translation and shows a badge

**What to build:** On every `http`/`https` page, in the top frame only, the content script mounts a round 40 px button at the right edge of the viewport, vertically centred. Clicking it runs the page toggle exactly like `Alt+A`; clicking again restores. While the page is translated a green check badge shows and `aria-pressed` is `"true"`. The button follows toggles from any other caller. It is isolated from the page: it never changes `body.innerHTML` or root attributes, page CSS cannot change or hide it, page listeners never see its clicks, and hover translation ignores it. Only one button exists even when a newer content script instance replaces an older one. In this Ticket the button always shows (with a key); the setting, `never`, fullscreen, no-key behaviour, and the idle half-hidden slide come in later Tickets.

Follow the Spec's Implementation Decisions for these parts exactly:

- **New module** `utils/floating-button.ts`, plain TypeScript: `createFloatingButton(deps)` with deps `{ document, translator, getSettings, watchSettings, openOptions, signal }`, created in `entrypoints/content.ts` next to the page translator only when the exported `isTopFrame(window)` helper is true. It returns a test-only handle (for example `{ button }`) to reach the closed shadow root. Until Ticket 04 wires `openOptions`, pass a placeholder that Ticket 04 replaces.
- **Mounting and isolation**: host `<bilingual-web-floating-button>` appended to `document.documentElement`, never inside `<body>`; closed shadow root with one `<style>` and one `<button type="button">`; `:host { all: initial !important; position: fixed !important; z-index: 2147483647 !important; … }`; no stylesheet added to the page.
- **Look**: 40 px white circle, subtle border and shadow, dark Lucide `languages` icon inlined as SVG with its ISC license notice as a legal comment (`/*! … */` with `@license`); `scripts/check-zip.mjs` asserts the built `content-scripts/content.js` contains the notice. Dark colour scheme follows `prefers-color-scheme`. Fixed position: right edge, centred at 50% of the viewport height. (The idle half-hidden offset and the near/hover/focus slide are Ticket 06.)
- **Badge**: 14 px `#16a34a` circle with a white check SVG at the button's top-left, inside the shadow root, only while `translator.getState()` is `translated`; driven by `onStateChange`.
- **Click**: with `hasApiKey` true, `translator.toggle()`; a click while a toggle is in flight is ignored; `click` and `pointerdown` call `stopPropagation` at the button.
- **Accessibility**: native tab stop; `aria-label` "Translate page"; `aria-pressed` `"true"`/`"false"`; `title` "Translate page" / "Show original" by state; visible `:focus-visible` ring. Copy lives in `utils/messages.ts`.
- **Hover**: the host tag is added to `EXCLUDED_SELECTOR` in `utils/paragraph-collector.ts`.
- **Lifetime**: on `signal` abort the host is removed and all listeners detach; before mounting, any existing `bilingual-web-floating-button` host is removed.
- **Docs**: `docs/behavior.md` gains a "Floating button" section under Page translation covering placement, click = toggle, the badge rule, iframes (top frame only), isolation, accessibility, and single instance. Ripple lines: Toggle lists the floating button as a trigger; Extension surfaces' invalidation sentence adds that invalidation removes the floating button and its listeners; Hover translation adds the floating button to what sends nothing; Insertion and restore notes the button lives outside `<body>` and is untouched by restore.

**Source:** `specs/2026-11-09/16-floating-translate-button.md` (User Stories 1–8, 11–13, 22, 24–27; Implementation Decisions: New module, Mounting and isolation, Look (except idle offset and near detection), Badge, Click (key set), Accessibility (except no-key title), Hover, Lifetime, Docs (as listed above); Testing Decisions: Toggle, State sync, Restore, Iframe, Single instance, Isolation, Keyboard, Propagation, Hover). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 2, 3, 4, 5, 10, 11, 12, 14, 15).

**Blocked by:** 02: The page translator announces page state changes.

- [x] A click on the button translates the page (badge shown, `aria-pressed="true"`, `title` "Show original"); a second click restores it (no badge, `aria-pressed="false"`, `title` "Translate page").
- [x] Toggling through the translator directly (as `Alt+A` and the popup do) and an `always` start update the badge; a hover translation does not.
- [x] With the button mounted, translate then restore in both display modes leaves `body.innerHTML` and the root element's attributes equal to the pre-translate snapshot.
- [x] `isTopFrame` returns false for a fake window whose `top` differs from `self`, and true otherwise; the content script in the top frame creates the button.
- [x] Starting a second content script context leaves exactly one host; aborting the signal removes the host.
- [x] With a page `<style>` of `* { all: unset } button { display: none }`, the host's computed `position` is `fixed` and the inner button's `display` is not `none`.
- [x] The control is a native `<button type="button">`, not disabled, with no negative `tabIndex`, and has the `aria-label` "Translate page".
- [x] A `click` listener on `document` does not see the button's click.
- [x] Holding the hover modifier over the host sends no translation request.
- [x] `pnpm check:zip` fails if the built content script lacks the Lucide ISC license notice, and passes with it.
- [x] `docs/behavior.md` has the "Floating button" section and the four ripple lines listed above.

**Validation results:** `pnpm compile` passed; targeted suite passed (210 tests); `pnpm test` passed (435 tests); `pnpm check:zip` passed with the full Lucide ISC notice preserved. A temporary ZIP with the license marker removed was rejected by `check-zip.mjs` (exit 1). Documentation grep passed. TDD seams: the specified floating-button handle with the real translator, content entrypoint, and paragraph collector; initial toggle/mount/exclusion checks were red before implementation. Keyboard Tab/Enter/Space and real-page Chrome appearance are intentionally deferred until after merge and recorded in the backlog before handoff.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/floating-button.test.ts utils/content.test.ts utils/paragraph-collector.test.ts utils/page-translator.test.ts` — toggle, state sync, restore, top frame, single instance, isolation, keyboard, propagation, and hover tests pass in jsdom (closed shadow root reached through the test-only handle).
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds, packages, and contains the license notice.
- `grep -n "Floating button" docs/behavior.md` — the new section is present.
- Manual (after merge, recorded as untested if not done): in Chrome, Tab reaches the button and Enter and Space activate it; it looks clean on `x.com` and a news article.
