Status: completed
# 02: The X post-text rule holds for later content, `always` rules, and leaves hover alone

**What to build:** On x.com and the other listed hostnames, every page-translation path follows the post-text rule from Ticket 01: posts and replies that load after the page is translated (infinite scroll, opening a thread) send only their post text, and an `always` site rule's automatic start sends only post text. Hover translation is unchanged: holding the hover modifier over a non-post paragraph on X (for example a display name) still translates it, and toggling afterwards keeps that hover translation and does not re-send it, as today.

Follow the Spec's **Dynamic content** and **Hover** decisions: added subtrees go through the same content-selector filter as the initial collection; `paragraphAt` and hover rules ignore the site list. If Ticket 01's wiring already makes a case pass, this Ticket adds the tests that pin it; change code only where a test shows a gap.

**Docs:** in `docs/behavior.md`, the Dynamic content subsection names the site-content filter, and Hover's "Toggling then translates the rest of the page except skipped page-level regions" also notes the site-content rule. The Site content subsection from Ticket 01 stays accurate.

**Source:** `specs/2026-11-09/13-translate-only-post-text-on-x.md` (User Stories 12, 13, 17; Implementation Decisions: Dynamic content, Hover, Docs; Testing Decisions: Dynamic content, `always` rule, Hover). Brief: `briefs/2026-11-09/08-translate-only-post-text-on-x.md` (Acceptance 4, 5, 6, 9 for the X rule, 10).

**Blocked by:** 01 (Toggling translation on X collects only post text).

- [x] On `x.com`, an X-like `article` appended after the toggle sends only its post text; its name, handle, timestamp, counts, and labels are not sent.
- [x] With `siteRules['x.com'] = 'always'`, the automatic start on `x.com` sends only post text.
- [x] On `x.com`, holding the hover modifier over a display-name paragraph sends that display name.
- [x] On an unlisted hostname, appended content is collected as today (existing dynamic-content tests pass unchanged).
- [x] `docs/behavior.md` Dynamic content and Hover lines mention the site-content rule.

**Validation:**
- `pnpm test utils/page-translator` — dynamic content, `always` start, and hover cases on `x.com`; existing behaviour unchanged.
- `pnpm test utils/content` — content-script wiring (hover and auto-start) still passes.
- `grep -n "Site content" docs/behavior.md` — Dynamic content and Hover reference it.
- `pnpm compile` — type check passes.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- Manual (after merge, record as untested if not run): in real Chrome on an x.com post page with replies, translations appear only under post and reply text; names, handles, date, counts, and buttons appear once and untranslated; scrolling in more replies translates only their text.

## Validation results

- Tests exercise the Spec's agreed page-translator seam: DOM events, settings/hostname dependencies, fake viewport observation, and texts sent to the translation boundary. Each regression case was added and run individually. Dynamic content, always startup, and non-post hover already passed with Ticket 01's shared filter; no additional production change was needed.
- The appended X-like article registers only its post text. The always rule starts translated and sends only main/quoted/reply text. Hover sends a display name, preserves the same translation through the toggle without resending, and restore returns the exact original markup.
- `pnpm test utils/page-translator`: passed, 142 tests, including unchanged unlisted-site dynamic-content coverage.
- `pnpm test utils/content`: passed, 2 files / 15 tests (content wiring and imports).
- `grep -n "Site content" docs/behavior.md`: passed; Dynamic content and Hover references present.
- `pnpm compile`: passed.
- `pnpm test`: passed, 21 files / 400 tests.
- `pnpm check:zip`: passed; valid Manifest V3 zip built.
- Manual real-Chrome X post/replies/scroll check not run; deferred until after merge as specified. Recorded as backlog `2026-11-09-s-13-translate-only-post-t-01` in separate commit `5b94f81`.
