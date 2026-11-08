Status: completed
# 01: Page translation reads ahead one viewport height below the visible area

**What to build:** While a page is translated, paragraphs up to one full viewport height below the visible area are requested before they scroll into view, so the next screen is usually already translated when the reader reaches it. Above the visible area the read-ahead stays at 200 px. The distance follows the viewport's current height (a taller or resized window reads further ahead) with no resize listener. Every other translation rule is unchanged: each paragraph is still sent at most once per run, and batching, concurrency, the cache, the target-language skip, page regions, and the spinner behave as before.

Follow the Spec's Implementation Decisions exactly:

- **Root margin:** the page run's viewport `IntersectionObserver` root margin changes from `200px 0px` to `200px 0px 100% 0px` (top, right, bottom, left). Chromium resolves top/bottom percentages against the root's current height on every intersection update, so this is one current viewport height. The exported root-margin constant stays the single definition of the value; rewrite its doc comment to say: read ahead one viewport height below and 200 px above.
- **Nothing else** in the page run changes: paragraphs are still unobserved once requested.
- **Docs:** in `docs/behavior.md` Viewport gating, rewrite the whole first bullet (the `200px 0px` / "just below the fold" text) to state the read-ahead (one viewport height below, 200 px above, follows the current viewport height), the trade-off (some text the user never reaches is translated), and the known limit (a page whose article scrolls inside its own `overflow` container gets no read-ahead, as today's 200 px does not apply there either).

**Source:** `specs/2026-11-08/09-pre-translate-one-screen-ahead.md` (all User Stories, Implementation Decisions, Testing Decisions). Brief: `briefs/2026-11-08/05-pre-translate-one-screen-ahead.md` (Acceptance 1-5; Acceptance 6 is a manual check after merge).

**Blocked by:** None (can start immediately).

- [x] The page run's viewport observer is created with root margin `200px 0px 100% 0px`; the existing test `'watches the viewport with a 200px vertical root margin'` is renamed (for example `'reads ahead one viewport height below and 200px above'`) and asserts that value through the fake `IntersectionObserver`.
- [x] The root-margin value lives only in the exported constant, whose doc comment states the read-ahead.
- [x] Existing send-once tests (a paragraph reported intersecting twice is sent once) and the rest of the suite still pass unchanged.
- [x] `docs/behavior.md` Viewport gating's first bullet states the one-viewport-below / 200 px-above read-ahead, that it follows the current viewport height, the extra-translation trade-off, and the inner-scroll-container limit; `200px 0px` without the bottom margin no longer appears there.

**Validation:**
- `pnpm install` — the worktree has no `node_modules` yet.
- `pnpm compile` — type check passes.
- `pnpm test` — the renamed root-margin test asserts `200px 0px 100% 0px`, and all existing tests (including send-once) pass. jsdom computes no layout, so Acceptance 1-3 distances rest on the root margin value and the IntersectionObserver contract, not a geometric test.
- `pnpm check:zip` — the extension bundle still builds and packages.
- `grep -q '200px 0px 100% 0px' docs/behavior.md && ! grep -q 'root margin `200px 0px`,' docs/behavior.md` — behavior doc records the new read-ahead and drops the old value.
- Manual (after merge, recorded as untested if not run): in real Chrome with the unpacked build, scroll a long article at a normal pace and confirm paragraphs rarely show a spinner on arrival; in DevTools Network, requests go out about one screen ahead and nothing far below is requested.

## Validation results

- Confirmed seam: the Spec's existing fake `IntersectionObserver` boundary, exercised through `createPageTranslator().toggle()`, plus unchanged send-once coverage through the translation stub.
- `pnpm install` — passed; dependencies installed and WXT types generated, lockfile unchanged.
- Red: `pnpm test utils/page-translator.test.ts -t 'reads ahead one viewport height below and 200px above'` — failed as expected with received `200px 0px` versus expected `200px 0px 100% 0px`.
- Green: the same targeted command — passed after changing the single exported constant.
- `pnpm compile` — passed.
- `pnpm test` — passed: 17 files, 322 tests, including unchanged send-once coverage.
- `pnpm check:zip` — passed: valid Manifest V3 zip.
- The behavior-document grep command above and `git diff --check` — passed.
- Real Chrome manual checks were not run; tracked in backlog record `2026-11-08-s-09-pre-translate-one-scr-01`, including viewport resize and above/below distance checks. jsdom does not validate browser geometry or request latency.
- Full independent review follows this Ticket commit in the pipeline's Review Agent, per ship-spec-auto.
