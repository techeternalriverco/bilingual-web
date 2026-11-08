Status: completed
# 02: Retry re-sends only the failed paragraph

**What to build:** Pressing Retry on a paragraph's inline error re-sends that paragraph alone, through the same Batcher as viewport-gated paragraphs: paragraphs retried within the 100 ms debounce share one request. While it is pending the error stays (the button may be disabled to stop double sends). On success the error element is replaced by the translation; on failure it is replaced by a fresh error with the new failure's message and a working Retry. Retry belongs to the current translation run: after restore, a pending retry inserts nothing. Paragraphs that already succeeded are never re-sent.

**Source:** `specs/2026-11-08/04-display-modes-and-errors.md` (User Stories 11, 12; Implementation Decisions: Retry; Testing Decisions: Errors). Spec 03's Batcher and debounce: `specs/2026-11-08/03-lazy-dynamic-and-cache.md`. Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 13).

**Blocked by:** 01: Show a typed inline error on paragraphs whose batch failed.

- [x] With a batch of several paragraphs failed (`fetch` stubbed to 401), then `fetch` fixed, pressing Retry on one paragraph sends a request containing exactly that paragraph's text; the other failed paragraphs keep their errors and are not sent.
- [x] On success, that paragraph's error element is gone and its translation is shown in its place (one translation element, no leftover error).
- [x] On a second failure, the paragraph shows a fresh error with the new failure's message, and its Retry works again.
- [x] Pressing Retry on two paragraphs within 100 ms sends them in one request.
- [x] Restore while a retry is pending: the late response inserts nothing, and `body.innerHTML` is byte-for-byte as before translating.
- [x] Clicking Retry does not trigger anything on the host page beyond the extension's own handler (the click does not propagate to host listeners, and a Retry inside a host link does not navigate).
- [x] `docs/behavior.md` records Retry semantics: only that paragraph, shared batching within the debounce, replace on success, fresh error on failure, dropped after restore.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — Page translator Retry tests (exactly one paragraph re-sent, success replaces error, failure gives fresh error, debounce shares a request, dropped after restore, click does not reach host listeners) pass, plus all existing tests.
- `grep -q 'Retry' docs/behavior.md` — behavior doc records Retry.
- Manual (after merge, recorded as untested if not run): with an invalid key, translate a live page, fix the key on the options page, press Retry, and see the translation replace the error.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 173 passed, including Page translator Retry tests (exactly one paragraph re-sent, success replaces error, failure gives fresh error, debounce shares a request, second press ignored, dropped after restore, click does not reach host listeners or follow a link).
- `grep -q 'Retry' docs/behavior.md` — passed.
- Manual live-page check — not run (no browser in this session); recorded as untested.
