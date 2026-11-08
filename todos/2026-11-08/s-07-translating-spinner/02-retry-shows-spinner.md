Status: completed
# 02: Retry shows the pending spinner while the retried request is pending past 300 ms

**What to build:** Pressing Retry on an inline error keeps the error (button disabled) for up to 300 ms. If the retried paragraph still has no result then, the pending spinner replaces the error; when the result arrives, the spinner (or the error, if no spinner showed yet) is replaced by the translation or a fresh error with a working Retry. A retry pending at restore inserts nothing later, spinner included.

Follow the Spec's Implementation Decisions: the retry hands the paragraph to the batcher like the initial send, so it starts the same 300 ms timer from Ticket 01; when that timer fires on a paragraph showing an error, the spinner replaces the error. A result within 300 ms replaces the error directly.

- **Docs:** `docs/behavior.md` Errors → Retry is rewritten to the rule above, the "Pending spinner" section covers Retry, and the doc comment on the session's retry function is updated to match.

**Source:** `specs/2026-11-08/07-translating-spinner.md` (User Stories 4, 6; Implementation Decisions: Timing, Replacement, Docs; Testing Decisions: Failure/Retry). Brief: `briefs/2026-11-08/03-translating-spinner.md` (Acceptance 3, 9).

**Blocked by:** 01 (A paragraph waiting past 300 ms shows a pending spinner where its translation will appear).

- [x] Retry with a slow stub (resolves after 1 s): before 300 ms the error stays with its button disabled and no spinner; after 300 ms the spinner has replaced the error; on resolve the translation replaces the spinner.
- [x] Retry with a fast stub (within 200 ms): no spinner at any point; the translation replaces the error directly.
- [x] Retry failing after 300 ms: the spinner is replaced by a fresh error whose Retry works.
- [x] Restore during a pending retry: no spinner or error appears afterwards and the page is byte-for-byte as before.
- [x] `docs/behavior.md` Retry section and the retry function's doc comment describe the error-then-spinner rule.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — new Retry page-translator tests for each criterion above pass, plus all existing tests.
- `grep -n -A8 '#### Retry' docs/behavior.md | grep -q '300 ms'` — Retry section records the rule.
- `pnpm check:zip` — the extension still builds and zips.

## Validation results

- Approved seam: page translator public API and DOM, with fake timers and a controllable translation-service stub, as specified in the source Spec.
- TDD: the slow Retry test first failed because the disabled error remained after 300 ms; after sharing the pending timer at batcher hand-off and replacing the error on expiry, it passed.
- Retry regression tests passed: slow success, fast success and fast failure with a MutationObserver proving no spinner flash, slow failure with a working fresh Retry, and restore both before and after the spinner appears with late success/failure dropped.
- `pnpm compile`: passed.
- `pnpm test`: passed, 16 files / 289 tests.
- Retry documentation grep check: passed; the retry function comment also describes the error-then-spinner rule.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Independent pipeline review follows this Ticket.
