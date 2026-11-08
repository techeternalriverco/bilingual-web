Status: completed
# 04: Set a site's rule from the popup

**What to build:** The popup, while a key is set and a content script answers, shows "This site:" with the hostname it got from the content script (no `tabs` permission is added) and a three-way control: "Default", "Always translate", "Never translate". It shows the saved rule for that hostname; choosing "Always translate" or "Never translate" saves that rule under the hostname in `siteRules`, and choosing "Default" removes the hostname's entry. When the rule in effect for the open page (as reported by its content script) is `never`, the translate button is disabled and the popup shows "Translation is off for this site." When no content script answers, the site-rule control is not shown. All strings live in the messages module.

Decision taken for this Ticket (Spec: the open page keeps its current state until the next load): the disabled translate button and note follow the rule the content script reports for the open page, not a rule just changed in the popup.

**Source:** `specs/2026-11-08/05-hover-and-site-rules.md` (User Stories 10, 11, 12, 14; Implementation Decisions: Site rules, On page load, popup strings; Testing Decisions: Popup and options). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Popup contents; Acceptance 14).

**Blocked by:** 03: Apply a site's always/never rule when its page loads.

- [x] With a content script answering for `example.com`, the popup shows "This site:" and `example.com`, with the control on "Default" when no rule is saved, or on the saved rule.
- [x] Choosing "Always translate" saves `siteRules['example.com'] = 'always'`; "Never translate" saves `'never'`; "Default" removes the `example.com` entry; rules for other hostnames are kept.
- [x] When the content script reports the rule `never`, the translate button is disabled and "Translation is off for this site." is shown.
- [x] When no content script answers, no site-rule control is shown (the existing "Not available on this page." stays).
- [x] The manifest gains no `tabs` permission.
- [x] "This site:", "Default", "Always translate", "Never translate", and "Translation is off for this site." are in the messages module.
- [x] `docs/behavior.md` describes the popup's site-rule control and the disabled translate state.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — new popup tests (each criterion above, asserting the settings written) pass, plus all existing tests.
- `grep -q 'Translation is off for this site.' docs/behavior.md && grep -q 'Never translate' docs/behavior.md` — behavior doc records the control.
- `pnpm check:zip && ! grep -q '"tabs"' .output/chrome-mv3/manifest.json` — the extension still builds and zips, and the built manifest has no `tabs` permission.
- Manual (after merge, recorded as untested if not run): set always/never from the popup on a live site, reload, and confirm the popup state and page behaviour.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 236 tests passed (6 new popup site-rule tests in `entrypoints/popup/App.test.tsx`; 3 new `saveSiteRule` tests in `utils/settings.test.ts`).
- `grep -q 'Translation is off for this site.' docs/behavior.md && grep -q 'Never translate' docs/behavior.md` — passed.
- `pnpm check:zip && ! grep -q '"tabs"' .output/chrome-mv3/manifest.json` — passed.
- Manual live-site check — not run (headless pipeline); recorded as untested.
