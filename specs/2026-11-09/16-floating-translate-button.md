Status: ready_for_planning
# Floating translate button

Brief: `briefs/2026-11-09/10-floating-translate-button.md`

## Problem Statement

The page toggle is reachable only through `Alt+A`, which readers forget or never learn, or through the popup, which takes two clicks. Nothing on the page shows whether it is translated, and a new user without an API key has no visible way into setup from the page they want to read.

## Solution

Every `http`/`https` page shows a small round button at the right edge of the window, half tucked off-screen while idle. It slides fully into view when the pointer comes near it or it has keyboard focus. Clicking it runs the same toggle as `Alt+A`; a green check badge shows while the page is translated. With no API key it still shows and opens the options page. A new setting, on by default, shows or hides it, and both the popup and the options page can change it live in every open tab. It is hidden on `never` sites, in iframes, and in fullscreen. Dragging it is a separate Spec (`specs/2026-11-09/17-drag-the-floating-button.md`); in this Spec it sits at a fixed vertical position.

## User Stories

1. As a reader, I want a translate button on the page, so that translating is one click away.
2. As a reader, I want clicking it to do exactly what `Alt+A` does, so that both ways behave the same.
3. As a reader, I want clicking it again to restore the original, so that I can compare.
4. As a reader, I want a green check badge while the page is translated, so that I can tell at a glance.
5. As a reader who used hover translation only, I want no badge, so that the badge means the whole page is translated.
6. As a reader who toggled with `Alt+A` or the popup, I want the button to follow, so that it never shows a stale state.
7. As a reader on an `always` site, I want the badge once the page auto-translates, so that the button agrees with the page.
8. As a reader, I want the popup's button label to agree with the page after I click the floating button, so that both surfaces agree.
9. As a reader, I want the button half hidden at the right edge while idle, so that it does not cover what I read.
10. As a reader, I want it to slide fully into view when my pointer comes near, so that it is easy to hit.
11. As a keyboard user, I want to reach it with Tab and see it fully when focused, so that I can use it without a mouse.
12. As a keyboard user, I want Enter and Space to activate it, so that it behaves like any button.
13. As a screen reader user, I want an accessible name and a pressed state, so that I know what it does and whether the page is translated.
14. As a new user without an API key, I want the button to show and open the options page, so that I find setup.
15. As a new user without an API key, I want its tooltip to say "Set your OpenRouter API key to start translating.", so that I know why it opens settings.
16. As a reader on a site with a `never` rule, I want no button, so that the site stays untouched.
17. As a reader, I want a switch in the options page to show or hide the button, so that I can turn it off everywhere.
18. As a reader, I want the same switch in the popup, so that I can turn it off without opening settings.
19. As a reader, I want that switch to show "Saved." like every other setting, so that I know it stuck.
20. As a reader, I want the switch to apply to every open tab at once, so that I need no reload.
21. As a reader who never touched the switch, I want the button on, so that I discover it.
22. As a reader, I want no button inside iframes, so that embedded content does not sprout buttons.
23. As a reader watching fullscreen video, I want the button hidden, so that it does not cover the video.
24. As a reader on a page with aggressive CSS, I want the button to look the same, so that sites cannot break it.
25. As a reader, I want only one button after an extension update, so that old instances do not leave copies.
26. As a reader, I want restore to leave the page exactly as before, so that the button does not disturb the page.
27. As a reader, I want hover translation to ignore the button, so that holding Shift over it sends nothing.
28. As a maintainer, I want `docs/behavior.md` to describe the button and its setting, so that later work keeps them.

## Implementation Decisions

- **Setting**: `floatingButtonEnabled: boolean`, default `true`, added to `Settings` and `DEFAULT_SETTINGS` in `utils/settings-values.ts`, so it reaches `PageSettings` and the existing `pageSettingsChanged` push. `isPageSettings` in `utils/messaging.ts` requires it to be a boolean.
- **Options page**: a new card after the Hover translation card, heading "Floating button", holding a `Switch` (`components/Switch.tsx`) labelled "Show floating translate button" with help "A button at the right edge of every page that translates it with one click." and `SavedStatus` feedback, saving with `saveSettings({ floatingButtonEnabled })`. Copy lives in `utils/messages.ts`.
- **Popup**: the same switch and `SavedStatus` row, shown while a key is set, after the translation style control and before the site rule control, inside `ActivePageControls`. With no key the popup is unchanged (notice and Settings link); the options page is the place to change it then.
- **Page translator state events**: `PageTranslator` in `utils/page-translator.ts` gains `onStateChange(listener: (state: PageState) => void): () => void`, called whenever `getState()` changes (toggle from any caller, `always` start, abort). Hover translations do not change the state and fire nothing.
- **New module** `utils/floating-button.ts` (plain TypeScript, no UI framework): `createFloatingButton(deps)` with deps `{ document, translator, getSettings, watchSettings, openOptions, signal }` (same `getSettings`/`watchSettings` shape as the page translator). It is created in `entrypoints/content.ts` next to the page translator, only in the top frame. The check is a small exported helper `isTopFrame(win: { top: unknown; self: unknown })` (true when `win.top === win.self`), called with `window`, so it can be unit-tested with a fake window (jsdom's `window.top` cannot be stubbed). The manifest already omits `all_frames`, so Chrome injects the script only into the top frame; the helper also covers on-demand injection.
- **Mounting and isolation**: one host element `<bilingual-web-floating-button>` appended to `document.documentElement` (after `<body>`, never inside it), so `body.innerHTML` and the root element's attributes are unaffected and the body `MutationObserver` never sees it. The host gets a closed shadow root holding a `<style>` and one `<button type="button">`. The host's look is pinned with `:host { all: initial !important; position: fixed !important; z-index: 2147483647 !important; … }` inside the shadow stylesheet (important shadow-context declarations beat non-important and important page rules on the host), and page rules such as `button { display: none }` cannot reach inside the shadow root. No stylesheet is added to the page.
- **Visibility**: the host exists only while all hold: `floatingButtonEnabled` is true in the latest page settings, the site rule in effect (`translator.getSiteRule()` after `translator.ready`) is not `never`, and `!document.fullscreenElement` (jsdom reports `undefined`, Chrome `null`). Settings pushes add or remove it live; `fullscreenchange` hides and restores it. Before the first settings read resolves it is not shown; when settings cannot be read it is not shown.
- **Look**: a 40 px circle with the `--card`-like white background, a subtle border and shadow, and a dark "文A"-style translate icon, the Lucide `languages` icon inlined as SVG with its ISC license notice as a legal comment (`/*! … */` with `@license`) so minification keeps it. `scripts/check-zip.mjs` asserts the built `content-scripts/content.js` still contains the notice. Dark color scheme follows `prefers-color-scheme`. Idle, the button is translated 50% of its width off the right edge (`right: 0`, `transform: translateX(50%)`). "Near" is detected without covering the page: a passive, capture-phase `pointermove` listener on `document` (removed on abort) toggles a `near` class inside the shadow root when the pointer is within 48 px of the button's visible area; the class, `:host(:hover)`, and `button:focus-visible` slide it to `translateX(0)`. Nothing outside the button's own box intercepts pointer events. The button is 40 px (a constant, used for geometry because measured rects are not relied on). Transition 150 ms; none under `prefers-reduced-motion: reduce`. Fixed vertical position in this Spec: centred at 50% of the viewport height.
- **Badge**: while `translator.getState()` is `translated`, a 14 px green circle (`#16a34a`, white check SVG) sits at the button's top-left, inside the shadow root. Original state shows none. No progress or error state.
- **Click**: with `hasApiKey` true, a click calls `translator.toggle()` (the same toggle the popup and `Alt+A` reach through messaging, so the key gate and site rule apply; the injection retry is not needed because this script is already live). With `hasApiKey` false, a click calls `openOptions()` and sends no translation request. A click while a toggle is in flight is ignored. Like Retry, the button's `click` and `pointerdown` are handled by the extension alone: `stopPropagation` at the button so host page listeners (for example outside-click handlers) never see them.
- **Opening options**: content scripts cannot call `runtime.openOptionsPage`. A new message `{ type: 'openOptionsPage' }` from the content script is answered by a background listener (in `utils/messaging.ts`, registered in `entrypoints/background.ts`) that calls `browser.runtime.openOptionsPage()`. `openOptions` in deps sends it.
- **Accessibility**: the `<button>` is a normal tab stop; Enter and Space activate it natively. `aria-label` is "Translate page"; `aria-pressed` is `"true"` while translated and `"false"` otherwise. `title` is "Translate page" / "Show original" by state, or "Set your OpenRouter API key to start translating." with no key. Focus ring visible with `:focus-visible`.
- **Hover**: pointer events on the button retarget to the host, which is not a block tag and is outside `<body>`; `paragraphAt` finds no paragraph there. Additionally the host tag is added to `EXCLUDED_SELECTOR` in `utils/paragraph-collector.ts` so it can never be collected.
- **Lifetime**: on `signal` abort (WXT invalidation when a newer instance starts) the host is removed and all listeners (settings watch, state listener, `fullscreenchange`) detach. Before mounting, the module removes any existing `bilingual-web-floating-button` host (left by an instance that did not clean up), so at most one exists.
- **Existing test updates (in scope)**: fakes typed as `PageTranslator` in `utils/messaging.test.ts` (around lines 166 and 193) gain a no-op `onStateChange`; tests that pin the full settings shape gain `floatingButtonEnabled`: `utils/messaging.test.ts` (push `toHaveBeenCalledWith`, around lines 51–66), `utils/settings.test.ts` (around lines 15, 47, 130), and `utils/settings-values.test.ts` (around line 12).
- **Docs**: `docs/behavior.md` gains a "Floating button" section under Page translation (placement, idle/hover/focus slide, click = toggle, badge rule, no-key behaviour and tooltip, `never`, iframe, fullscreen, isolation, accessibility, single instance) and the `floatingButtonEnabled` row in the Settings table. Ripple lines: Toggle lists the floating button as a trigger; Extension surfaces' invalidation sentence adds that invalidation removes the floating button and its listeners; Site rules' `never` bullet adds that no floating button is shown; API key gate notes the button opens options with no key; Settings access lists `floatingButtonEnabled` among live settings and the `openOptionsPage` message; Hover translation adds the floating button to what sends nothing; Insertion and restore notes the button lives outside `<body>` and is untouched by restore.

## Testing Decisions

- Good tests drive `createFloatingButton` in jsdom with a fake translator (or the real page translator with stubs, as `utils/page-translator.test.ts` does) and assert what a user can observe: the host's presence, the button's `aria-pressed`, `title`, badge presence, and calls to `toggle`/`openOptions`. The closed shadow root is reached through a test-only handle returned by `createFloatingButton` (for example `{ button }`), not through `host.shadowRoot`.
- Toggle: a click translates (translator state `translated`, badge shown, `aria-pressed="true"`); a second click restores.
- State sync: toggling through the translator directly (as `Alt+A`/popup messaging does) and an `always` start update the badge; a hover translation does not.
- Restore: with the button mounted, translate then restore in both display modes; `body.innerHTML` and root attributes equal the pre-translate snapshot.
- No key: the button shows; a click calls `openOptions` and the translate stub is never called; `title` is the no-key prompt.
- `never`: no host is mounted.
- Setting: a settings push with `floatingButtonEnabled: false` removes the host; `true` brings it back; a never-saved setting reads as `true`.
- Fullscreen: with `document.fullscreenElement` stubbed via `Object.defineProperty(document, 'fullscreenElement', { configurable: true, get })` and a `fullscreenchange` dispatched, the host is removed; clearing it restores.
- Iframe: `isTopFrame` returns false for a fake window whose `top` differs from `self` and true otherwise; `utils/content.test.ts` (top frame) shows the button is created.
- Single instance: starting a second content script context (as `utils/content.test.ts` does) leaves exactly one host.
- Isolation: with a page `<style>` of `* { all: unset } button { display: none }`, `getComputedStyle(host).position` is `fixed` and the inner button's `display` is not `none` (jsdom 31 resolves both from the shadow stylesheet).
- Keyboard: user-event cannot Tab into or send keys to a closed shadow root, so unit tests assert the control is a native `<button type="button">`, not disabled, with no negative `tabIndex`, and activate it with `user.click`. Tab, Enter, and Space go to the manual check.
- Propagation: a `click` listener on `document` does not see the button's click.
- Near: a `pointermove` within 48 px of the button adds the `near` class; one farther away removes it; a click on page content beside the button reaches the page.
- Hover: holding the modifier over the host sends nothing.
- Messaging: `isPageSettings` rejects a missing or non-boolean `floatingButtonEnabled`; the background `openOptionsPage` listener calls `browser.runtime.openOptionsPage`.
- Options and popup: the switch saves `floatingButtonEnabled`, shows "Saved.", and reflects the saved value.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual check after merge: on x.com and a news article the button looks clean, is half hidden while idle, slides in on approach and on Tab focus, activates with Enter and Space, toggles, shows the badge, and hides in fullscreen video.

## Out of Scope

- Dragging and the remembered position (`specs/2026-11-09/17-drag-the-floating-button.md`).
- Other controls on the page, a close button or per-site hiding, progress or errors on the button, horizontal dragging or left docking, iframes, a toolbar icon, and changes to translation itself (Brief Out of scope).
