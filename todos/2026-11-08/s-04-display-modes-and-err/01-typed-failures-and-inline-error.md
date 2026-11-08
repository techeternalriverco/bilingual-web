Status: completed
# 01: Show a typed inline error on paragraphs whose batch failed

**What to build:** When a batch fails, each of its paragraphs shows, in place of its translation, an inline error element that says briefly what went wrong, plus a Retry button (the button is wired in Ticket 02). Today a failed batch just leaves its paragraphs untranslated with no sign.

The Translation service reports a typed failure per batch, and the type survives the trip from the background to the content script (the `translateBatch` reply carries the failure type and, for `http`, the status, instead of only an error string):

| Type | Cause | Message |
|---|---|---|
| `invalidKey` | HTTP 401 or 403 | "Invalid OpenRouter API key." |
| `insufficientCredits` | HTTP 402 | "OpenRouter credits exhausted." |
| `rateLimited` | HTTP 429 | "Rate limited by OpenRouter." |
| `http` | any other non-2xx status | "OpenRouter error (HTTP <status>)." |
| `network` | `fetch` rejects, or the request exceeds a 60 s timeout | "Network error." |
| `badResponse` | malformed output (no content, not a JSON array of the right length) | "Unexpected response from the model." |

The strings, and the button label "Retry", live in the messages module. The error element is extension-owned (like the translation element, it is never collected as a paragraph and its own nodes are not translated), and restore removes it, so `body.innerHTML` is byte-for-byte as before. A failed batch writes nothing to the cache (unchanged).

**Source:** `specs/2026-11-08/04-display-modes-and-errors.md` (User Stories 10, 13; Implementation Decisions: Errors; Testing Decisions: Errors, `docs/behavior.md`). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Scope: Errors; Acceptance 13).

**Blocked by:** None (can start immediately).

- [x] The Translation service rejects a failed batch with a typed failure: 401 and 403 → `invalidKey`, 402 → `insufficientCredits`, 429 → `rateLimited`, other non-2xx → `http` with the status, rejected `fetch` → `network`, a request still pending after 60 s → `network` (aborted), malformed model output → `badResponse`.
- [x] The failure type (and `http` status) reaches the content script through the messaging module; a reply that is missing or unrecognised counts as `network`.
- [x] With `fetch` stubbed to 401, every paragraph of the failed batch shows an inline error with "Invalid OpenRouter API key." and a "Retry" button where its translation would be; with `fetch` rejected, they show "Network error.". Paragraphs in other, successful batches show their translations.
- [x] The error element is never collected as a paragraph (the `MutationObserver` does not pick it up) and is never sent for translation.
- [x] Restore removes every error element; `body.innerHTML` is byte-for-byte as before translating. An error for a run that was already restored is dropped.
- [x] All seven strings are in the messages module; no UI text is hard-coded elsewhere.
- [x] `docs/behavior.md` replaces "A failed batch ... leaves its paragraphs untranslated" (Insertion and restore, and Batches and concurrency) with the inline error, and gains an error-types table with the causes and messages above.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — new Translation service tests (each status → type, rejected fetch, 60 s timeout with fake timers, malformed output), messaging test (failure type survives the reply), Page translator tests (401 and rejected fetch → inline errors with Retry, other batches unaffected, restore byte-for-byte, error not collected) pass, plus all existing tests.
- `grep -q 'Invalid OpenRouter API key.' docs/behavior.md && grep -q 'insufficientCredits' docs/behavior.md && grep -q '60 s' docs/behavior.md` — behavior doc records the error types.
- Manual (after merge, recorded as untested if not run): save an invalid key, translate a live page, and see the inline error under each paragraph.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 167 passed (17 files), including the new Translation service typed-failure tests (each status, rejected fetch, 60 s timeout with fake timers, malformed output), messaging failure tests, and Page translator inline-error tests.
- `grep` behavior doc check — passed.
- Manual live-page check — not run (no browser in this session); recorded as untested.
