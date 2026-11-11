Status: completed
# 02: Translation-only mode hides the whole original X post, mentions included

**What to build:** In translation-only mode on X, a translated post hides its whole original text, including the nested mention `div`s that Ticket 01 made inline content of the post, while its translation (with its links) stays visible. Bilingual mode is unchanged. Other sites are unchanged.

Follow the Spec's Implementation Decisions exactly:

- **Translation-only display**: the page display marks a unit paragraph with the extension-owned attribute `data-bilingual-web-unit`, added together with the translated mark and removed with it and on restore. The stylesheet hides every child of a translated unit except its translation, error, spinner, and excluded content (such as the Show more link).
- **Bilingual mode**: unchanged; the unit is a `div`, so the blank-line rule applies as before.
- **Docs**: `docs/behavior.md` Display modes: translation-only hides a unit's whole original; rewrite "Nested blocks (their own paragraphs) … stay visible" with the X unit exception.

**Source:** `specs/2026-11-11/21-keep-mentions-and-urls-in-x-translations.md` (User Stories 13, 14, 16; Implementation Decisions: Translation-only display, Docs; Testing Decisions: Translation-only, Restore, Existing tests rewritten — "reveals only the changed original in translation-only mode…"). Brief: `briefs/2026-11-11/13-keep-mentions-and-urls-in-x-translations.md` (Acceptance 8, 10).

**Blocked by:** 01 (X post text is one paragraph).

- [x] In translation-only mode, the mention `div` of a translated X post (live fixture) is hidden; the translation and its links stay visible.
- [x] Excluded content (the Show more link), error, and spinner inside a translated unit stay visible as today.
- [x] `data-bilingual-web-unit` is present only while the post is translated and is removed on restore; restore leaves `body.innerHTML` byte-for-byte.
- [x] Bilingual mode display of X posts is unchanged.
- [x] `utils/page-translator.test.ts` "reveals only the changed original in translation-only mode…" is rewritten: the nested paragraph is no longer sent separately and is hidden with its post.
- [x] `docs/behavior.md` Display modes describes the X unit exception.

**Validation results:**
- TDD: the live X mention wrapper was visible (`display: block`) before the display fix; the regression test then passed with it hidden and restore byte-for-byte.
- `pnpm compile`: passed.
- Targeted tests: 268 passed across 2 files.
- Full suite: 615 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip (100.17 kB).
- Attribute and documentation grep checks passed.
- Read-only validator ran all required checks; live-browser QA remains a post-merge Firstmate check.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/page-display.test.ts utils/page-translator.test.ts` — unit marking, hiding, and restore tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n "data-bilingual-web-unit" -r utils entrypoints` — the attribute is set by the display and used by the stylesheet.
- `grep -n -i "translation-only" docs/behavior.md` — the Display modes line names the X post-text exception.
