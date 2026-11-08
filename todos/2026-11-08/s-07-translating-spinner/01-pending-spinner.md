Status: completed
# 01: A paragraph waiting past 300 ms shows a pending spinner where its translation will appear

**What to build:** On every translation path (page toggle, `always` site rule on load, content added later, hover), a paragraph handed to the batcher that still has no translation or inline error after 300 ms shows a small spinner as its last child, exactly where its translation will appear. The translation or inline error replaces it when the batch is answered; a result within 300 ms (for example a fully cached batch) shows no spinner at all. Restore removes every spinner and cancels every pending timer, so the page is byte-for-byte as before. Spinners are never collected as paragraphs and never make the dynamic-content observer queue new requests. Retry behavior is Ticket 02; this Ticket leaves Retry working as today.

Follow the Spec's Implementation Decisions exactly:

- **Pending mark:** a `span` with `display: block`, attribute `data-bilingual-web-pending`, and `aria-hidden="true"`, appended as the paragraph's last child. It holds no text node; the ring and the reduced-motion "…" are CSS (`::before`/`::after` content), so its `textContent` is empty.
- **Timing:** the session starts a 300 ms timer for a paragraph when it hands the paragraph to the batcher. Showing the paragraph's translation or error before it fires cancels it. Timers and spinner elements live in in-memory maps, never in the DOM. The 300 ms covers the 100 ms debounce; batching, concurrency, timeouts, and caching are unchanged.
- **Replacement:** inserting a translation or an inline error first removes the paragraph's spinner.
- **Restore:** ending the session cancels every pending timer and removes every spinner with the other inserted elements.
- **Exclusion:** the pending attribute joins the extension-owned selectors in the paragraph collector's exclusion list.
- **Look:** in the existing injected stylesheet (present on every path that can show a spinner, hover included): a ring about `1em` tall and wide, `currentColor` border with one transparent side, `opacity: 0.4`, rotating via a keyframe animation. Under `@media (prefers-reduced-motion: reduce)` the ring and animation are replaced by a static "…" in `currentColor` at the same opacity. All rules use `!important` and extension-owned selectors only.
- **Translation-only mode:** no code change expected; the original stays visible while pending because a paragraph is marked translated only when its translation is inserted. A test pins it.
- **Docs:** `docs/behavior.md` gains a "Pending spinner" section (300 ms, per batch result, position, replacement, restore, exclusion, look, reduced motion, accessibility; Retry is added in Ticket 02), and "Insertion and restore" lists the spinner among inserted elements restore removes.

**Source:** `specs/2026-11-08/07-translating-spinner.md` (User Stories 1–5, 7–14; Implementation Decisions: Pending mark, Timing, Per batch result, Budget, Replacement, Restore, Exclusion, Look, Translation-only mode, Docs; Testing Decisions except Retry). Brief: `briefs/2026-11-08/03-translating-spinner.md` (Acceptance 1–9, except Retry in 3).

**Blocked by:** None (can start immediately).

- [x] With fake timers and a stub resolving after 1 s: no spinner before 300 ms; after 300 ms a `[data-bilingual-web-pending]` span is the paragraph's last child; on resolve the translation takes its place at the same position and no spinner remains.
- [x] With a stub resolving within 200 ms of the batch flush: no spinner appears at any point (MutationObserver or per-tick check).
- [x] A batch failing after 300 ms: the spinner is replaced by the inline error.
- [x] Hover, an `always` site rule on load, and content appended after toggling each show the spinner past 300 ms.
- [x] Restore while spinners show and timers are pending: no spinner afterwards, none appears when the timers would have fired, and `body.innerHTML` and root attributes are byte-for-byte as before.
- [x] A paragraph collector test shows the pending mark is never collected; a page translator test shows inserting spinners queues no extra `translate` calls.
- [x] The spinner has `aria-hidden="true"` and empty `textContent`; the injected stylesheet contains a `prefers-reduced-motion: reduce` rule that removes the animation (string assertion).
- [x] In translation-only mode, a pending paragraph's original text stays visible (not matched by the stylesheet's hide selector) while its spinner shows.
- [x] `docs/behavior.md` has a "Pending spinner" section, and "Insertion and restore" mentions the spinner.

**Validation:**
- `pnpm install` — the worktree has no `node_modules` yet.
- `pnpm compile` — type check passes.
- `pnpm test` — new page-translator, page-display, and paragraph-collector tests for each criterion above pass, plus all existing tests.
- `grep -q 'Pending spinner' docs/behavior.md && grep -q 'data-bilingual-web-pending' docs/behavior.md` — behavior doc records the rules.
- `pnpm check:zip` — the extension still builds and zips.

## Validation results

- Approved seams: page translator public API and DOM, paragraph collector public API, and injected page-display stylesheet, as specified in the source Spec.
- TDD: observed failing slow-spinner, stylesheet, and pending-exclusion tests before each implementation slice; each passed after its matching change.
- `pnpm install`: passed; dependencies installed and WXT types generated.
- `pnpm compile`: passed.
- `pnpm test`: passed, 16 files / 283 tests, including spinner timing, fast-result non-flash, failures and missing results, hover/always/dynamic paths, restore with active and unexpired timers, exclusion, no extra requests, accessibility, reduced-motion CSS, and translation-only original visibility.
- Documentation grep checks: passed.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Real Chrome visual, scrolling, reduced-motion, and fully cached reload checks remain manual; these will be recorded in the component backlog before handoff.
- Independent pipeline review follows after Ticket 02.
