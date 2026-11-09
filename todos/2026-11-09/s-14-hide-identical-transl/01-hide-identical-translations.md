Status: completed
# 01: A translation returned unchanged inserts nothing and leaves the paragraph handled

**What to build:** On every site and every page-translation path (toggle, `always` site rule, content added later, hover translation, Retry), when the model returns a paragraph's translation unchanged, the page shows the paragraph once. "Unchanged" means the returned text, with every whitespace run collapsed to one space and trimmed, is exactly equal to the paragraph's source text (the collected own text, already collapsed and trimmed). Case and punctuation count as differences, so such translations are still shown.

For an unchanged result: the paragraph's pending spinner is removed and its timer cancelled; any inline error it shows (for example after Retry) is removed; no translation span is inserted; the paragraph is not marked translated, so translation-only mode keeps its original visible. The paragraph stays in the session's requested set, so neither the viewport, the page run, nor hover sends it again until restore. Restore still leaves `body.innerHTML` byte-for-byte as before. A result that differs is handled as today (insert the translation, mark the paragraph translated). The Translation service cache is unchanged: a cached unchanged result goes through the same check.

Follow the Spec's **Where**, **On equal**, **On different**, and **Cache** decisions: the check sits in the page translator's batch result handling, for each paragraph with a returned translation. No change to what is sent or cached.

**Docs:** in `docs/behavior.md`, record the rule under Insertion and restore (or a short "Identical translations" subsection beside it); add "returned unchanged" to Display modes' list of paragraphs that keep their original visible; and update the lines the rule makes incomplete so they cover an unchanged result (spinner or error removed, nothing inserted, never sent again): Pending spinner ("The result removes the spinner before inserting its translation or error."), Retry ("On success the spinner, or the error … is replaced by the translation"), and Hover translation ("hovering a paragraph already translated, pending, or showing an error … sends nothing" and "never re-sends a hover-translated paragraph").

**Source:** `specs/2026-11-09/14-hide-identical-translations.md` (User Stories 1–11; Implementation Decisions: Where, On equal, On different, Cache, Docs, Docs ripple; Testing Decisions: all). Brief: `briefs/2026-11-09/08-translate-only-post-text-on-x.md` (Acceptance 8, 9, 10).

**Blocked by:** None (can start immediately).

- [x] An identical result inserts no element with `data-bilingual-web-translation` or `data-bilingual-web-error` under the paragraph, and the paragraph has no `data-bilingual-web-translated`.
- [x] A result equal to the source except for leading, trailing, or repeated whitespace is treated as identical.
- [x] A result differing only in case, and one differing only in punctuation, are each inserted and marked translated.
- [x] After an identical result, scrolling the paragraph out of and back into the viewport, and holding the hover modifier over it, send nothing more (the `translate` stub is not called again).
- [x] In translation-only mode an identical paragraph's original stays visible (no `data-bilingual-web-original` wrapper, nothing hidden).
- [x] With fake timers, a slow identical result (after the 300 ms spinner shows) removes the spinner.
- [x] A failed paragraph retried and answered identically loses its inline error and gets no translation.
- [x] A hover-translated paragraph answered identically inserts nothing.
- [x] After an identical result, restore leaves `body.innerHTML` as before.
- [x] `docs/behavior.md` records the rule and the Display modes, Pending spinner, Retry, and Hover translation lines cover an unchanged result.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/page-translator.test.ts utils/content.test.ts` — identical, whitespace, case/punctuation, no-resend, translation-only, spinner, Retry, hover, and restore tests pass (jsdom, fake `IntersectionObserver`, `translate` stub returning chosen texts).
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- `grep -n -i "unchanged" docs/behavior.md` — the rule and the rippled lines are present.

## Validation results

- TDD seam: the approved `createPageTranslator` public interface in jsdom, with fake `IntersectionObserver`, fake timers, and a controlled `translate` dependency.
- Red → green: the exact unchanged-result test first failed because a duplicate translation span was inserted, then passed with an equality guard. The whitespace-normalization test then failed with the exact-only guard, then passed after whitespace collapsing and trimming.
- Added 14 cases covering unchanged DOM and original visibility, whitespace, case/punctuation differences, no resend until restore, fast/slow results, Retry cleanup, hover, `always`, and dynamic content on X and an unlisted hostname.
- Independent validator evidence: `result:validate-identical#1`; all six final checks exited 0.
- `pnpm compile`: passed.
- `pnpm test utils/page-translator.test.ts utils/content.test.ts`: 2 files, 161 tests passed.
- `pnpm test`: 21 files, 414 tests passed.
- `pnpm check:zip`: passed; valid Manifest V3 package at `.output/bilingual-web-0.1.0-chrome.zip` (95,056 bytes).
- `grep -n -i "unchanged" docs/behavior.md`: passed; 11 matches, including all required rule/ripple sections.
- `git diff --check`: passed.
- Real-Chrome/OpenRouter smoke testing was not performed; follow-up recorded as `2026-11-09-s-14-hide-identical-transl-01` in `backlog/backlog.jsonl`.
- The separate pipeline Review Agent reviews the complete implementation before the Spec may become `completed`.
