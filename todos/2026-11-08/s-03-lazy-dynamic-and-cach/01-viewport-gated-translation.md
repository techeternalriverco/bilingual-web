Status: completed
# 01: Translate paragraphs only when they enter the viewport

**What to build:** After the toggle puts a page in the translated state, a collected paragraph is no longer sent at once. The Page translator registers each collected paragraph with an `IntersectionObserver` (`rootMargin: 200px 0px`), and only paragraphs reported intersecting go through the target-language skip and into the Batcher. Paragraphs that become visible together still share a request: pending paragraphs flush on a 100 ms debounce, or immediately when a batch reaches its limits (20 paragraphs / 2,000 characters). A paragraph is sent at most once per translation run. Restore disconnects the observer, drops pending (unflushed) paragraphs, and leaves the page byte-for-byte as before; a later translate registers paragraphs again.

**Source:** `specs/2026-11-08/03-lazy-dynamic-and-cache.md` (User Stories 1, 2, 10; Implementation Decisions: Viewport gating, `docs/behavior.md`; Testing Decisions: fake `IntersectionObserver`, Viewport gating, Ripple). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 5, 10).

**Blocked by:** None (can start immediately).

- [x] A controllable fake `IntersectionObserver` test helper exists (jsdom has none): tests can report chosen elements as intersecting and observe the `rootMargin` and the observed/unobserved/disconnected elements.
- [x] The observer is created with `rootMargin: 200px 0px`.
- [x] Paragraphs never reported intersecting are never sent to the translation service.
- [x] Reporting several paragraphs intersecting together sends them in one batch after the 100 ms debounce; reporting more than a batch's limits sends full batches without waiting for the debounce.
- [x] A paragraph reported intersecting twice (scrolled out and back) is sent only once per run; the target-language skip still applies to intersecting paragraphs.
- [x] Restore disconnects the observer; a paragraph reported intersecting after restore is not sent, and pending paragraphs are not flushed after restore.
- [x] Spec 02's existing Page translator tests (and any other test that assumed every paragraph is sent at once) are updated to drive the fake `IntersectionObserver`, and still cover insertion, byte-for-byte restore, target-language skip, batches, failed-batch isolation, late responses, and rapid toggles.
- [x] `docs/behavior.md` replaces "Toggling translates every collected paragraph at once." with viewport gating: the `200px 0px` root margin, the 100 ms debounce, and the immediate flush at batch limits.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — viewport gating tests (unreported never sent, intersecting sent batched after debounce, full batch flushes early, sent once per run, restore disconnects and drops pending) pass, plus all updated existing tests.
- `grep -q '200px 0px' docs/behavior.md && grep -q '100 ms' docs/behavior.md && ! grep -q 'every collected paragraph at once' docs/behavior.md` — behavior doc records viewport gating.
- Manual (after merge, recorded as untested if not run): on a long live article with DevTools Network open, translate and confirm requests go out only as you scroll.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 11 files, 134 tests passed, including the new viewport gating tests in `utils/page-translator.test.ts` (unreported never sent, 200px 0px root margin, one batch after the 100 ms debounce, full batch flushes early, sent once per run, restore disconnects and drops pending) and the updated Spec 02 tests driven by the fake `IntersectionObserver` (`utils/testing/fake-intersection-observer.ts`).
- `grep` behavior doc check — passed.
- Manual live-article check — not run (no browser in this run); recorded as untested.
