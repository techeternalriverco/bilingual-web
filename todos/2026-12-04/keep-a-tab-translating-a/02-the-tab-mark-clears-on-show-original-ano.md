Status: in_progress
# 02: The tab mark clears on show original, another hostname, and tab close

**What to build:** The tab mark ends exactly when the Spec says: when the reader's toggle moves the page back to the original; when a content script starts on a newly loaded, shown top-frame page in that tab on a different hostname (so a later page on the first hostname shows the original); when the tab is closed; and when the browser restarts or the extension is reloaded, updated, or disabled. Content-script invalidation, page unload, navigation, and a background prerender of another hostname's page do not clear it. A clear that still fails after one retry leaves the toggle's result standing. `docs/behavior.md` describes how the mark ends, and every line that names an `always` start among a rule's paths is updated as the Spec's Docs decision says.

**Source:** `specs/2026-12-04/keep-a-tab-translating-a.md`

**Covers:** #2, #3, #7

**Blocked by:** 01

- [x] After the reader shows the original on a page, the next page on the same hostname in that tab shows the original (Brief Acceptance 2).
- [x] After a page on hostname B starts in the marked tab, B shows the original and a later page on A in that tab also shows the original (Brief Acceptance 3).
- [x] Closing a tab leaves no mark data for it.
- [x] A prerendered page on another hostname does not clear the mark before it is shown.
- [x] Content-script invalidation does not clear the mark.
- [x] `siteRules` in storage is unchanged throughout (Brief Acceptance 8).
- [x] `docs/behavior.md` states every way the mark ends and the Pending spinner, Site content, Page regions, Insertion and restore, and Site rules updates the Spec lists.

**Validation:** `npx vitest run utils/messaging.test.ts utils/page-translator.test.ts utils/background.test.ts utils/content.test.ts` (clearing behaviour), `npm run compile` (types).

**Validation results:** 461 tests passed across the four specified Vitest files; `npm run compile` and `npm run check:zip` passed, with the three manifest permissions unchanged. The content entrypoint tests cover showing the original, a different hostname, tab close, invalidation, and simulated prerender activation and discard. The live GeFeiSites navigation, Chrome session lifetime, and browser-managed prerender and back/forward cache checks are deferred to the manual backlog.
