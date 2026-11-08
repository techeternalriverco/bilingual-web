Status: completed
# 02: Pick up content added after translation starts

**What to build:** While a page is in the translated state, content added later (infinite scroll, SPA navigation) is translated on the same terms as the initial page. A `MutationObserver` on `document.body`, active only while translated, runs added subtrees through the same Paragraph collector (same tag list, exclusions, and own-text rules) and registers the new paragraphs with the viewport observer from Ticket 01, so they are sent only once reported intersecting and still pass the target-language skip. Mutations caused by the extension's own inserted translation nodes are ignored and never retrigger collection. A paragraph already registered is not registered twice. Restore disconnects the `MutationObserver` together with the viewport observer, so nodes appended after restore are ignored.

**Source:** `specs/2026-11-08/03-lazy-dynamic-and-cache.md` (User Stories 3, 4, 5, 6; Implementation Decisions: Dynamic content, `docs/behavior.md`; Testing Decisions: Dynamic content). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 6, 7).

**Blocked by:** 01 (Translate paragraphs only when they enter the viewport).

- [x] Appending paragraphs after translation starts registers them with the viewport observer; they are not sent until reported intersecting, and are sent (batched) once they are.
- [x] Appended content inside excluded contexts (`code`, `pre`, `.notranslate`, `[translate="no"]`, `input`, `textarea`, `[contenteditable]`) is never sent, and appended paragraphs already in the target language are skipped.
- [x] Nodes appended after restore are not registered or sent.
- [x] The extension's own inserted translation nodes do not retrigger collection, and no paragraph is registered or sent twice because of them.
- [x] Restore still leaves `body.innerHTML` byte-for-byte as the page had it (including content appended while translated, minus the translations).
- [x] `docs/behavior.md` records dynamic-content pickup: observed only while translated, same collector rules and viewport gating, own nodes ignored, stopped by restore.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — dynamic-content tests (appended nodes registered and sent once intersecting, excluded and target-language content skipped, appended after restore ignored, own nodes do not retrigger) pass, plus all existing tests.
- `grep -qi 'MutationObserver\|dynamic content' docs/behavior.md` — behavior doc records dynamic-content pickup.
- Manual (after merge, recorded as untested if not run): on a live infinite-scroll site, translate, scroll until new items load, and confirm they translate as they enter the viewport.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 11 files, 140 tests passed, including the new dynamic-content tests in `utils/page-translator.test.ts` (appended nodes registered and sent once intersecting, appended paragraph root registered, exclusions and target-language skip, appended after restore ignored, own nodes do not retrigger, byte-for-byte restore with appended content).
- `grep` behavior doc check — passed.
- Manual live infinite-scroll check — not run (no browser in this run); recorded as untested.
