# Redesign the options page and popup: report

Brief: `briefs/2026-11-08/07-redesign-options-and-popup.md`
Base: `6cb4ad7b223a601b5cb1a0fe61f4eb2ff8928d24`
Head: `d79dc05`
Outcome: done

## Specs

1. `specs/2026-11-08/11-options-page-redesign.md` (Acc 1, 2, 4, 5, 6, 7 for options): merged, merge 4235b77 (dev 0425d48), 372 tests, review round 0 clean. Smells (backlog s-11-02..05): repeated saved-status wiring, hand-written help ids, unused Switch id fallback, duplicate 'Hover translation' name / region hint read twice / inconsistent status placement. Untested (backlog s-11-01): real-Chrome look, keyboard, screen reader, first-time setup. Closed backlog s-01-07 (save failures show no error). Extras: button hover underline, forced-colors switch fallback, save revision guard.
2. `specs/2026-11-08/12-popup-redesign.md` (Acc 2-7 for popup): merged, merge d9c769d (dev d79dc05), 381 tests; review round 1 fixed primary button slot during status load, round 2 passed. Smells (backlog s-12-02..04): duplicated popup selects and test tables, ActivePageControls name drift, naming/pattern drift vs options. Untested (backlog s-12-01): real-Chrome light/dark, focus, screen reader.

## Decisions

- Two Specs split by user-facing page: options first (it builds the shared stylesheet, switch, and saved-status pieces), popup second reusing them. Each stays at 3-4 Tickets. (to-spec Process step 3)
- One shared plain-CSS stylesheet with custom properties, `color-scheme: light dark`, and a `prefers-color-scheme: dark` block; no CSS framework or new dependency. (Brief Scope; Out of scope "no component library")
- Toggle switches are native `<input type="checkbox" role="switch">` styled with CSS, so keyboard, focus, and labels come for free. (Brief Scope; Acc 5)
- Saved feedback is an inline `role="status"` message next to the control after the save resolves ("Saved"), and "Couldn't save. Try again." when it rejects. Showing a failure is feedback, not a change to what a setting does. (Brief Scope "every change shows clear feedback"; backlog s-01-07 "save failures show no error")
- Contrast is backed by a test that parses the stylesheet tokens and checks every text/background pair is at least 4.5:1 in both schemes. (Brief Acc 4; spec-lint check 7 backed promises)
- Lint fixes applied: paths `assets/ui.css`, `components/Switch.tsx`, `components/SavedStatus.tsx`; CSS imported only from the two `main.tsx` files so it never reaches host pages; keep "Saved." string; region help strings listed, fieldset dropped; named section landmarks; explicit contrast pair list incl. 3:1 non-text pairs; visible active model option; failure seam via fakeBrowser storage.set reject; save-feedback rule documented; Spec 12 deps trimmed, `.popup` class, notice pair. (spec-lint; utils/messages.ts:17; utils/content-imports.test.ts:43-47)
- Lint decide 4: keep every existing accessible label; card headings give context. (Brief Acc 6 minimal test churn)
- Popup control order is not written in docs/behavior.md: kept as a layout detail owned by the Spec, not a product rule, so no doc rule was invented. (AGENTS.md "surface the gap"; Spec 12 Layout)

## Acceptance

Checks at d79dc05: `pnpm compile` ok, `pnpm test` 381/381 (20 files), `pnpm check:zip` valid MV3 zip.

1. pass: four named `section.card` regions (OpenRouter account, Translation, Page regions, Hover translation) with `aria-describedby` help lines (`entrypoints/options/App.tsx`, `App.test.tsx`).
2. pass: native `role="switch"` for regions and hover (`components/Switch.tsx`); every setting shows "Saved." or "Couldn't save. Try again." (`SavedStatus.test.tsx`, popup save-feedback tests); API key shows it only after Save.
3. pass: popup imports `assets/ui.css`, primary full-width Translate button first (placeholder while loading), all controls and notices present (order test).
4. pass: `color-scheme: light dark` plus dark token overrides; contrast test: 11 text pairs >= 4.5:1 and 6 non-text pairs >= 3:1 in both schemes (`assets/ui.test.js`).
5. pass: native controls, `:focus-visible` 2px accent outline on input/select/button/a/switch; keyboard Tab+Space tests; labels via `getByRole` names.
6. pass: no package.json/lockfile/wxt.config diff; `utils/settings*.ts` unchanged; docs settings table unchanged; built content script has no `ui.css` rules and manifest content_scripts has no CSS.
7. manual: in real Chrome, light and dark mode: options page and popup look polished and consistent; Tab shows focus everywhere; a fresh profile sets key, model, language without help. Also check disabled button looks disabled (backlog s-12-05) and the repeated "Hover translation" heading/label (backlog s-11-05).

Out of scope: no findings.
