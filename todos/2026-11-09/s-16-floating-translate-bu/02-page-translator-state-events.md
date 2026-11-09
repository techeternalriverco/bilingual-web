Status: completed
# 02: The page translator announces page state changes

**What to build:** Prefactor for the floating button. `PageTranslator` gains `onStateChange(listener: (state: PageState) => void): () => void`. Listeners are called whenever `getState()` changes: a toggle from any caller (popup, `Alt+A` messaging), an `always` site rule start, and abort. Hover translations do not change the state and fire nothing. The returned function unsubscribes. No user-visible change yet.

- **Existing test updates**: fakes typed as `PageTranslator` in `utils/messaging.test.ts` gain a no-op `onStateChange`.

**Source:** `specs/2026-11-09/16-floating-translate-button.md` (User Stories 6, 7; Implementation Decisions: Page translator state events, Existing test updates (`PageTranslator` fakes); Testing Decisions: State sync). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 4).

**Blocked by:** None (can start immediately).

- [ ] A listener sees `translated` after a toggle translates the page and `original` after the next toggle restores it.
- [ ] On a site whose rule is `always`, a listener registered before `ready` resolves sees `translated` once the page auto-translates.
- [ ] A hover translation fires no state change.
- [ ] A listener is not called when the state does not change, and is not called after it unsubscribes.
- [ ] Existing `PageTranslator` fakes compile with the new member.

**Validation results:** `pnpm compile` passed; translator/messaging suite passed (200 tests); `pnpm test` passed (425 tests). TDD seam: the specified `PageTranslator.onStateChange` interface, observed red before adding the implementation; always startup, hover, no-op toggle, abort, and unsubscribe are covered.

**Validation:**
- `pnpm compile` — type check passes, including the updated fakes.
- `pnpm test utils/page-translator.test.ts utils/messaging.test.ts` — state event tests pass in jsdom with the existing translator stubs.
- `pnpm test` — the full suite passes.
