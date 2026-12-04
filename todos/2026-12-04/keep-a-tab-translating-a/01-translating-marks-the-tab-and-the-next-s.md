Status: in_progress
# 01: Translating marks the tab and the next same-host page resumes

**What to build:** When the reader's toggle (floating button, popup button, or `Alt+A`, including a toggle sent after on-demand injection) moves a top-frame page from the original to the translated state, the background marks that tab with the page's hostname, in session-only extension storage the content script cannot reach directly. When a content script then starts on a newly loaded, shown top-frame page in a tab marked with that page's exact hostname (a reload included), the page enters the translated state automatically by the same path and key gate as an `always` site rule: the floating button shows its translated badge and `getPageStatus` reports `translated`, so the popup reads "Show original", and on-demand injection never toggles it back. A `never` rule or a missing API key prevents the automatic start. Hover-only translations, an `always` start, and a resume never set the mark, and `siteRules` is never written. Mark requests follow the page-settings retry policy (one retry; a failed read means no resume; a failed set leaves the toggle's result standing). `docs/behavior.md` describes the tab mark and the resume, as the Spec's Docs decision lists, for what this Ticket delivers.

**Source:** `specs/2026-12-04/keep-a-tab-translating-a.md`

**Covers:** #1, #4, #5, #6, #7

**Blocked by:** None (can start immediately)

- [x] After the reader toggles translation on in a tab on hostname A, a content script starting on another page on A in that tab translates it automatically, the floating button shows the translated badge, and its page status is `translated` (Brief Acceptance 1).
- [x] A content script starting in a different tab on hostname A shows the original (Brief Acceptance 4).
- [x] With a `never` rule for A, a marked tab's next page on A is not translated automatically (Brief Acceptance 5).
- [x] With no API key, a marked tab's next page sends nothing and stays original (Brief Acceptance 6).
- [x] After only hover translations on a page, the next page on the same hostname shows the original (Brief Acceptance 7).
- [x] `siteRules` in storage is unchanged by marking and resuming (Brief Acceptance 8).
- [x] A toggle that does not reach the translated state (no key, `never`) sets no mark.
- [x] An unanswered mark read is retried once, and a read that still fails leaves the page following its site rule.
- [x] A page still prerendering does not resume until it is shown.
- [x] No manifest permission is added.
- [x] `docs/behavior.md` states the mark, how it is set, the resume and its key gate and `never` rule, shown-pages-only, back/forward behaviour, and the Settings access, Extension surfaces, Toggle, Floating button, and Site rules updates the Spec lists.

**Validation:** `npx vitest run utils/messaging.test.ts utils/page-translator.test.ts utils/floating-button.test.ts utils/background.test.ts utils/content.test.ts` (marking, resume, status, badge, and storage behaviour), `npm run compile` (types), `npm run check:zip` (manifest permissions unchanged).

**Validation results:** 503 tests passed across the five specified Vitest files. The new content tests drive both entrypoints through Chrome's message boundary, inspect page status and the real floating button, and exercise failed/unanswered requests at the storage boundary. `npm run compile` and `npm run check:zip` passed; the generated manifest contains exactly `activeTab`, `scripting`, and `storage`.
