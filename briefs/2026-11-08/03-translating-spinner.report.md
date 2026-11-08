# Show a spinner while a paragraph is being translated: report

Brief: `briefs/2026-11-08/03-translating-spinner.md`
Base: `4353fb713171288e62fbd872e9da966de17d09ed`
Head: `73a3bd9`
Outcome: done

## Specs

1. `specs/2026-11-08/07-translating-spinner.md` (Acc 1-10): merged (dev b24c821), 289 tests, review round 1 clean. Smells (backlog s-07-02..05): startPending can orphan a timer (latent), 300 ms literal, duplicated mark helpers, timer/spinner map data clump. Untested (backlog s-07-01): real-Chrome look and timing.

## Decisions

- One Spec: about 3 Tickets. (to-spec Process step 3)
- "Entered the translation queue" = the moment the session hands the paragraph to the batcher (send), so the 300 ms runs from there and includes the 100 ms debounce. (Brief Scope 1; utils/page-translator.ts send)
- On Retry the inline error stays until 300 ms pass; then the spinner replaces it, and a result within 300 ms replaces the error directly. Keeps "no flash" for fast results and satisfies Acc 3. (Brief Scope 1, Acc 3)
- Spinner is an extension-owned `span` appended as the paragraph's last child, like translations and errors, and joins the owned-element exclusion list. (Brief Acc 1, 6; docs/behavior.md Insertion and restore)
- Lint fixes applied: Retry docs section and retry comment rewritten for the spinner; 300 ms rule is per batch result (cached paragraph in a mixed batch may show a spinner, batching unchanged); budget 300 ms - 100 ms debounce = 200 ms; fast-path test uses a 200 ms stub; manual check for a fully cached page. (spec-lint; Brief Out of scope "no change to batching, caching"; Acc 2)
- Review smell 5 (hover restore line in docs/behavior.md omitted spinners) fixed directly on dev as df10f27: a one-line doc correction the Spec's Docs bullet already required. (Brief Acc 9; AGENTS.md "update the document that owns it")
- Acceptance check noted docs lines 86 and 190 omit spinners; fixed on dev as a doc-only commit. (Brief Acc 9)

## Acceptance

Checks at 73a3bd9: `pnpm compile` ok, `pnpm test` 289/289 (16 files), `pnpm check:zip` valid MV3 zip.

1. pass: `send()` starts the 300 ms timer (`utils/page-translator.ts:206-211`); spinner appended as last child, replaced by the translation at the same spot (test "shows a spinner at 300 ms from queueing...").
2. pass: a result before 300 ms clears the timer; MutationObserver test sees no spinner at 100 ms debounce + 199 ms reply. Rule is per batch result (`docs/behavior.md:99`).
3. pass: inline error replaces the spinner; Retry keeps the disabled error until 300 ms, then spinner, then result (retry tests).
4. pass: hover, `always`, and dynamic content share `session.request` -> `send`; each shows the spinner with the stylesheet present.
5. pass: `end()` clears timers and removes spinners; restore is byte-for-byte in translation-only mode, late replies insert nothing.
6. pass: `PENDING_ATTRIBUTE` in `EXCLUDED_SELECTOR` (`utils/paragraph-collector.ts:52`); inserting spinners queues no requests.
7. pass: `aria-hidden="true"`, no child nodes; reduced-motion CSS swaps the ring for a static "…" (`utils/page-display.ts:61-70`, CSS content test; jsdom does not evaluate media queries).
8. pass: original stays visible while pending because only success marks the paragraph translated (test "keeps the original visible in translation-only mode...").
9. pass: suite passes; docs "Pending spinner" plus Insertion/restore, Retry, Hover updated. Two minor omissions (lines 86 and 190) also fixed after the check.
10. manual: in real Chrome on a slow long page, spinners appear about 300 ms after paragraphs scroll in; check light and dark sites; with OS reduced motion on, a static "…".

Out of scope: no findings.
