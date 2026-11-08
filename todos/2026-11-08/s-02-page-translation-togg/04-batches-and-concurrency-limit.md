Status: completed
# 04: Batch paragraphs per request and cap requests in flight at 4

**What to build:** Toggling a long page now splits paragraphs into several OpenRouter requests instead of one, and never runs more than 4 at once. The Batcher groups pending paragraphs into batches of at most 20 paragraphs and at most 2,000 characters of source text; a single paragraph longer than 2,000 characters is sent alone. The background Translation service runs at most 4 OpenRouter requests at once across all tabs through one shared concurrency limiter; queued batches start as earlier ones settle. A failed batch leaves only its own paragraphs untranslated.

**Source:** `specs/2026-11-08/02-page-translation-toggle.md` (User Stories 13, 14; Implementation Decisions: Batcher, Translation service (shared concurrency limiter), `docs/behavior.md`; Testing Decisions: Batcher, Translation service (at most 4 start)). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 10).

**Blocked by:** 01 (Alt+A translates the page's paragraphs and restores the original).

- [x] Batcher: 45 short paragraphs yield batches of 20, 20, 5; a batch never exceeds 2,000 characters of source text; a paragraph over 2,000 characters forms a batch on its own; order is preserved.
- [x] Translation service: with a stubbed `fetch` that never resolves and more than 4 batches submitted (from more than one tab), exactly 4 requests start; resolving one starts the next.
- [x] A batch that fails (rejected `fetch`, non-OK response, or length mismatch) leaves its paragraphs untranslated while other batches still insert their translations, and frees its concurrency slot.
- [x] `docs/behavior.md` records the batch limits (20 paragraphs / 2,000 characters, oversized paragraph alone) and the concurrency limit (4, across all tabs).

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — Batcher limit and oversized-paragraph tests, never-resolving-fetch concurrency test, and failed-batch isolation test pass, plus all existing tests.
- `grep -q '2,000' docs/behavior.md && grep -q '20 paragraphs' docs/behavior.md` — behavior doc records the limits.

## Validation results (2026-11-08)

- `pnpm compile` — pass.
- `pnpm test` — pass: 11 files, 123 tests (45 → 20/20/5 in order, 2,000-character cap incl. exact fill, oversized paragraph alone, never-resolving fetch starts exactly 4 across two tabs' batches, settling one starts the next, failed batch frees its slot, controller batches and failed-batch isolation).
- `grep` behavior doc checks — pass.
- Note: "across all tabs" holds because the background creates one Translation service; the service has no per-tab state, so the test submits batches with two tabs' titles to the one instance.
