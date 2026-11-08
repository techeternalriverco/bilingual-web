Status: ready_for_planning
# Popup redesign

Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md`

Depends on:
- `specs/2026-11-08/11-options-page-redesign.md`: `assets/ui.css` (tokens, light/dark, focus ring, buttons, selects) and `components/SavedStatus.tsx`.

## Problem Statement

The popup is unstyled browser controls: a translate button, display mode and style selects, the site rule, a settings link, and the no-key and not-available messages, with no hierarchy and no sign that a change was saved. It does not match the redesigned options page.

## Solution

The popup uses the same shared stylesheet as the options page. The translate/restore button is the full-width primary action at the top. Below it, compact rows for display mode, translation style, and the site rule, each with a saved confirmation. The no-key message and the not-available note are styled as clear notices, and the settings link sits at the bottom. The popup follows light and dark mode and is fully keyboard usable.

## User Stories

1. As a reader, I want the translate/restore button to be the obvious main action, so that I can translate in one click.
2. As a reader, I want the button label to keep saying "Translate page" or "Show original", so that I know what it will do.
3. As a reader, I want display mode, translation style, and the site rule in tidy rows under the button, so that I can adjust them quickly.
4. As a reader, I want each change to show "Saved.", so that I know it applied.
5. As a reader on a page the extension cannot reach, I want a clear "Not available on this page." notice with the button disabled, so that I understand why.
6. As a reader on a `never` site, I want the "Translation is off for this site." note styled as a notice, so that it is clear.
7. As a new user without a key, I want a friendly notice that links to the options page, so that I know the first step.
8. As a reader, I want the settings link always at the bottom, so that I can find it.
9. As a reader in dark mode, I want the popup dark and readable, so that it matches my system.
10. As a keyboard user, I want every popup control reachable with visible focus and an accessible label, so that I can use it without a mouse.
11. As a user, I want the popup to look like the options page, so that the extension feels like one product.

## Implementation Decisions

- **Stylesheet**: `entrypoints/popup/main.tsx` imports `assets/ui.css` (and only that file imports it on the popup side). The popup's `<main>` has the class `popup`; all popup layout rules (`width: 320px`, compact spacing) live under `.popup` in the same file. A notice style (notice text on notice background) serves the no-key, not-available, and never-site notices. No new dependency.
- **Layout**: top to bottom: the no-key notice (only without a key) or the translate/restore button (primary, full width) with the not-available or never-site note under it; then the display mode, translation style, and site rule rows, each with its label and a saved status; then the settings link.
- **Controls**: display mode, translation style, and site rule stay as selects (they are multi-choice, not on/off). There is no on/off setting in the popup, so no switch is needed there.
- **Saved status**: each select uses the shared saved-status component: "Saved." after its save resolves, "Couldn't save. Try again." on rejection.
- **Text**: existing strings stay; wording may be clarified in the messages module. `docs/behavior.md` lines quoting popup text that changes are updated.
- **Behaviour unchanged**: what each control saves, the toggle, injection, and the site-rule semantics are unchanged.

## Testing Decisions

- Good tests query by role and name.
- Primary action: the translate/restore button is the first interactive element when a key is set, and still reads "Translate page"/"Show original" and sends the same toggle.
- Every existing control and message is present in its state: no-key notice with options link; not-available note with disabled button; never-site note; display mode, style, and site rule selects; settings link.
- Saved status: each select shows "Saved." after its save resolves and the failure text when it rejects.
- Contrast and focus: the shared stylesheet tests from Spec 11 cover the popup; add the notice text on notice background pair (at least 4.5:1, both schemes) to the contrast test.
- Existing popup tests updated only for changed text or structure.
- Repo-wide: `pnpm compile`, `pnpm test`, `pnpm check:zip`.
- Manual checks after merge: in real Chrome, the popup in light and dark mode looks polished and matches the options page; Tab through every control.

## Out of Scope

- The options page: `specs/2026-11-08/11-options-page-redesign.md`.
- Everything the Brief lists as Out of scope.
