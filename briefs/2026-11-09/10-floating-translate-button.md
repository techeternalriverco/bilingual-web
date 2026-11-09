# Floating translate button

## Goal

Every web page shows a small floating button tucked against the right edge of the window. Clicking it translates the page, and clicking it again restores the original, exactly like `Alt+A`. A green check badge tells the reader at a glance that the page is translated. The reader can drag the button up or down out of the way, and can turn it off for all pages from the popup or the options page.

## Why

Today the page toggle is reachable only through `Alt+A`, which people forget or have never learned, or through the popup, which takes two clicks. A button on the page puts the main action one click away, right where the reader is reading. It also shows whether the page is translated without opening the popup, and gives new users without an API key a visible way into setup.

## Scope

- A floating translate button on every `http`/`https` page, in the top frame only.
- Clicking it runs the same toggle as `Alt+A` and the popup button, with the same key gate, injection retry, and site rules.
- Two states: original and translated. The translated state adds a green check badge. The button shows no progress, because paragraph spinners already do.
- The icon is a generic "文A"-style translate icon drawn as inline SVG. It may come from an openly licensed icon set such as Lucide, with the license respected. No other product's icon or look is copied.
- While idle, half of the button is hidden off the right edge. It slides fully into view when the pointer comes near it or it has keyboard focus.
- It can be dragged vertically along the right edge. The position is remembered for all sites and survives browser restarts. A press that barely moves counts as a click, not a drag.
- The button is hidden on pages where the site rule in effect is `never`.
- With no API key set, the button still shows. Clicking it opens the options page, and its tooltip reads "Set your OpenRouter API key to start translating."
- A new setting, on by default, shows or hides the button. Both the popup and the options page can change it, and the change reaches every open tab at once with no reload.
- The button never changes how the page looks or behaves apart from itself. Restore still leaves `body.innerHTML` and the root element's attributes byte-for-byte as they were. Host page CSS does not change the button's look.
- The button is keyboard reachable, has an accessible name, and exposes whether the page is translated.
- The button is hidden while the page is in fullscreen.
- `docs/behavior.md` documents the button and the new setting.

## Out of scope

- A second button or menu on the page for display mode, style, site rules, or other popup controls.
- A close button on the floating button, and any per-site way to hide it. The global setting and `never` site rules are the only ways to hide it.
- Showing translation progress or errors on the button.
- Dragging horizontally, docking on the left edge, or remembering a position per site.
- Showing the button inside iframes.
- Designing an extension icon for the toolbar or `chrome://extensions`.
- Changes to how translation itself works.

## Acceptance

1. On an `http`/`https` page with the setting on and a key set, a floating button appears at the right edge of the viewport, half hidden while idle, and slides fully into view when hovered or focused.
2. Clicking the button on a page showing the original translates it exactly as `Alt+A` would. Clicking it again restores the original. The popup button label agrees with the page state afterwards.
3. While the page is translated, the button shows a green check badge. In the original state, including a page with only hover translations, it shows none.
4. Toggling the page with `Alt+A`, the popup, or an `always` site rule updates the button's state to match.
5. After restore, `body.innerHTML` and the root element's attributes are byte-for-byte as before translating, in both display modes, while the button stays visible.
6. Dragging the button vertically moves it along the right edge without toggling the page. After a reload, and on another site, it appears at the dragged position. A press with negligible movement toggles the page.
7. On a page whose site rule in effect is `never`, no button is shown.
8. With no API key, the button shows. Clicking it opens the options page and sends no translation request, and its tooltip reads "Set your OpenRouter API key to start translating."
9. Turning the setting off in the popup or the options page removes the button from every open tab with no reload, and turning it on brings it back. The options page and popup show "Saved." feedback like every other setting. A never-saved setting reads as on.
10. The button is not rendered inside iframes.
11. The button can be focused with Tab and activated with Enter or Space. It has an accessible name and exposes the translated state (for example `aria-pressed`).
12. A page stylesheet with aggressive global rules (for example `* { all: unset }` or `button { display: none }`) does not change the button's look or hide it.
13. The button is hidden while the document is in fullscreen and returns when fullscreen ends.
14. When a newer content script instance replaces an older one, only one button remains on the page.
15. `docs/behavior.md` describes the floating button and the new setting with its default.
16. In Chrome, on a real page such as `x.com` or a news article, the button looks clean, does not cover page content while idle, and the drag, toggle, and badge all work. (manual)
