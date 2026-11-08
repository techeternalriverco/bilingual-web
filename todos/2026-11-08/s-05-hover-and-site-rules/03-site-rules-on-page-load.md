Status: completed
# 03: Apply a site's always/never rule when its page loads

**What to build:** Settings gain `siteRules`: a map from hostname (`location.hostname`) to `always` | `never`; a hostname with no entry follows the default behaviour. Rules persist in `chrome.storage.local` with the other settings, so they survive restarts. When the content script starts on a page, it reads the rule for that hostname once:

- `always`: the page enters the translated state automatically, exactly as if the toggle had been pressed, subject to the same key gate (no key → nothing sent and the page stays original).
- `never`: the toggle entry point (keyboard command and popup action) is a no-op that leaves the page original and sends nothing, and hover translation sends nothing.
- No rule: unchanged behaviour.

The rule read at load governs the page for its lifetime: changing a rule takes effect from the next page load, and the open page keeps its current state. The content script exposes its hostname and the rule in effect for the page over messaging, alongside its state, for the popup (Ticket 04).

**Source:** `specs/2026-11-08/05-hover-and-site-rules.md` (User Stories 11, 13, 14, 15, and 10 for the load behaviour; Implementation Decisions: settings, Site rules, On page load, `docs/behavior.md`; Testing Decisions: Site rules). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Scope: per-site rules; Acceptance 14).

**Blocked by:** 01: Hold the modifier over a paragraph to translate just that paragraph.

- [x] Settings read `siteRules` as an empty map when never saved; a saved rule is read back on a later read (persists in storage).
- [x] With `always` for the page's hostname and a key set, starting the content script starts translation (visible paragraphs reach the translate dependency) and the page state is `translated`.
- [x] With `always` and no key, starting the content script sends nothing and the state stays `original`.
- [x] With `never` for the hostname, the toggle sends nothing and the state stays `original`; the modifier over a paragraph sends nothing.
- [x] A rule for another hostname has no effect on this page; a rule saved after the content script started does not change the open page's behaviour.
- [x] The page-state reply also carries the page's hostname and the rule in effect (`default`, `always`, or `never`).
- [x] `docs/behavior.md` gains `siteRules` in the settings table and a Site rules section: keyed by hostname, `always` and `never` semantics, key gate, effect from the next page load.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — settings tests (`siteRules` default and persistence), content-side site-rule tests (each criterion above), and messaging test (state reply carries hostname and rule) pass, plus all existing tests.
- `grep -q 'siteRules' docs/behavior.md && grep -qi 'next page load' docs/behavior.md` — behavior doc records site rules.
- `pnpm check:zip` — the extension still builds and zips.
- Manual (after merge, recorded as untested if not run): set always and never on two live sites, restart Chrome, and confirm each behaves as set.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 227 tests passed (settings `siteRules` default and persistence; 7 site-rule tests in `utils/page-translator.test.ts`; messaging tests for the status reply and `getActiveTabPage`).
- `grep -q 'siteRules' docs/behavior.md && grep -qi 'next page load' docs/behavior.md` — passed.
- `pnpm check:zip` — passed (valid Manifest V3 zip).
- Manual Chrome-restart check — not run (headless pipeline); recorded as untested.
