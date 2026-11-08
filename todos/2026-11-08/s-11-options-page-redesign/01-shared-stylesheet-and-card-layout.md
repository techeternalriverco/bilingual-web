Status: completed
# 01: Options page shows settings in four titled cards, styled by a shared light/dark stylesheet

**What to build:** Opening the options page shows a centred column of four cards in the system font, following the system light or dark mode: "OpenRouter account" (API key with its storage note and credit-limit link, and Model), "Translation" (Target language), "Page regions" (the existing region controls and hint), and "Hover translation" (the hover on/off control and the modifier). Each card is a named `region` landmark, and each option has a one-line explanation exposed as its control's accessible description. The model list's highlighted option is visibly highlighted, and every interactive element shows a focus ring when focused by keyboard. Settings save exactly as today; only layout, help text, and styling change. Region and hover on/off controls stay plain checkboxes in this Ticket (Ticket 02 turns them into switches); the per-control "Saved." status is Ticket 03.

Follow the Spec's Implementation Decisions:

- **Shared stylesheet** `assets/ui.css`: plain CSS, imported only from `entrypoints/options/main.tsx` (the popup imports it in Spec 12), never from `App.tsx`, `utils/messages.ts`, or anything the content script can reach. Colour, spacing, radius, and font tokens as CSS custom properties on `:root`; colour tokens are opaque hex only (no `rgba`, no `color-mix`). `color-scheme: light dark`; colour tokens overridden under `@media (prefers-color-scheme: dark)`. Font stack `system-ui, -apple-system, "Segoe UI", Roboto, sans-serif`. Styles cards, headings, help text, text inputs, selects, primary and secondary buttons, the switch (track and thumb, used by Ticket 02), the saved and error status (used by Ticket 03), links, `[role="option"][aria-selected="true"]`, and a `:focus-visible` ring (2 px outline in the accent token, with offset) covering inputs, selects, buttons, links, and switches. Define every token the contrast test below needs now, so later Tickets only add markup. No CSS framework, no new dependency.
- **Card layout:** centred column, max width about 640 px; each card a `<section aria-labelledby>` pointing at its `h2`. Each option row: label, control, one-line help text tied with `aria-describedby`.
- **Help text** (English, in the messages module; existing accessible labels stay exactly as they are): API key "Your key from openrouter.ai. Translation requests are billed to it." plus the existing storage note and link; Model "The model that translates. You pay OpenRouter's price for it."; Target language "The language pages are translated into."; Page regions: the existing hint as the card's description, and the `fieldset` with legend "Translate these page regions too" is dropped in favour of the card heading; Header "Translate the site's header too.", Footer "Translate the site's footer too.", Navigation "Translate the site's navigation menus too.", Sidebar "Translate the site's sidebars too."; Hover translation "Hold a key while pointing at a paragraph to translate just that paragraph."; Hover modifier "The key to hold."
- **Docs:** in `docs/behavior.md`, update the page regions line that quotes "four checkboxes under 'Translate these page regions too'" so it names the "Page regions" card (Ticket 02 changes "checkboxes" to switches), and any other line that quotes options-page text changed here.

**Source:** `specs/2026-11-08/11-options-page-redesign.md` (User Stories 1-4, 6, 7, 12-14, 16; Implementation Decisions: Shared stylesheet, Card layout, Cards and help text, Model list focus, Behaviour unchanged, Docs; Testing Decisions: Cards, Help text, Contrast, Focus, Existing tests). Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md` (Acceptance 1, 4, 5, 6).

**Blocked by:** None (can start immediately).

- [x] The options page shows four `region` landmarks named "OpenRouter account", "Translation", "Page regions", "Hover translation", each containing its controls (API key and Model; Target language; the four region controls; hover on/off and Hover modifier key).
- [x] Every control (API key, Model, Target language, each region, Hover translation, Hover modifier key) has the accessible description listed above (`toHaveAccessibleDescription`); the storage note and credit-limit link stay next to the key field.
- [x] A test reads `assets/ui.css`, extracts the hex colour tokens for light and dark, and asserts in both schemes at least 4.5:1 for: body text on page background and on card background; help text on card; link on card; primary button text on accent; secondary button text on its background; saved status colour on card; error status colour on card; placeholder text on input background; highlighted model option text on its background; and at least 3:1 against the card background for: focus ring, switch track off and on, switch thumb on its track, input and select borders.
- [x] A test asserts the stylesheet has a `:focus-visible` rule covering inputs, selects, buttons, links, and switches, a `prefers-color-scheme: dark` block, `color-scheme: light dark`, and the system font stack.
- [x] `assets/ui.css` is imported from `entrypoints/options/main.tsx` only; no module reachable from the content script imports it, and no new dependency is added to `package.json`.
- [x] Every setting saves the same values as before; existing tests change only for changed text or structure (for example `RegionSettings.test.tsx` no longer finds the `group` legend; the API key note test may no longer require it to be the field's next sibling).
- [x] `docs/behavior.md` no longer quotes "Translate these page regions too" and names the "Page regions" card.

## Validation results

- TDD seams are the Spec's agreed RTL roles/names/descriptions and stylesheet source checks. Card and description tests failed before their implementations; contrast and focus tests failed before the stylesheet/ring.
- `pnpm compile`: passed.
- `pnpm test`: 19 files, 352 tests passed.
- `pnpm check:zip`: passed; options CSS is packaged, no content-script CSS is emitted.
- Import grep: no disallowed matches. Documentation quote grep: passed.
- Manual Chrome light/dark visual and keyboard checks were not run in this terminal; tracked in the run's backlog before review handoff.
- The stylesheet test uses JavaScript to read the file with Node fs without adding Node type dependencies.

**Validation:**
- `pnpm install` — if `node_modules` is missing.
- `pnpm compile` — type check passes.
- `pnpm test` — new card, description, contrast, and focus tests pass; the existing suite passes.
- `pnpm check:zip` — the bundle builds and packages with the stylesheet.
- `grep -rn "ui.css" entrypoints utils components | grep -v "entrypoints/options/main.tsx\|entrypoints/popup/main.tsx"` prints nothing — the stylesheet is imported only from page entry modules.
- `! grep -q "Translate these page regions too" docs/behavior.md` — the docs quote is updated.
- Manual (after merge, record as untested if not run): open the options page in real Chrome in light and dark mode; it looks polished and Tab shows the focus ring on every control.
