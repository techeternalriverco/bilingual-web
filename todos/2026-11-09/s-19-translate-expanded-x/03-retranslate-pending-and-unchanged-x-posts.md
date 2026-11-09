Status: ready_for_agent
# 03: Expanding an X post mid-translation or after an unchanged result still ends with the full translation

**What to build:** On X and Twitter hosts, a post that expands at any point after the session first handled it ends up with the translation of its full new text, sent as exactly one request:

- While its first request is pending, the stale result for the old text inserts nothing, and only the new translation is shown.
- While its first request is still awaiting its target-language check, exactly one request is sent, with the new text.
- When its first result was returned unchanged or skipped as target language, the new text is requested.

Follow the Spec's **Change detection** ("handled covers every state on purpose") and **Re-translation** decisions: affected paragraphs include those pending, returned unchanged, and skipped as target language. Each paragraph carries an in-memory generation counter; a re-translation bumps it, and a request still awaiting its target-language check sends nothing when its generation is stale. Forgetting the old request id makes a stale batch result insert nothing.

**Source:** `specs/2026-11-09/19-translate-expanded-x-posts.md` (User Stories 5, 9; Implementation Decisions: Change detection, Re-translation; Testing Decisions: Pending, Language check race, Unchanged or skipped first result). Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md` (Acceptance 8, 9; Goal).

**Blocked by:** 02 (extends its change detection and re-translation path).

- [ ] On `x.com`, a change while the first request is pending: the first result arrives and inserts nothing; one request with the new text is sent and its translation is the only one shown.
- [ ] On `x.com`, a change while the first request's target-language check is pending yields exactly one request in total, with the new text.
- [ ] On `x.com`, a post first returned unchanged, and one first skipped as target language, are each requested again with the new text after a change.
- [ ] Restore during any of these states removes every translation, spinner, and error and leaves `body.innerHTML` unchanged; late results insert nothing.

**Validation:**
- `pnpm test utils/page-translator` — pending, language-check race, unchanged and skipped cases, restore.
- `pnpm compile` — type check passes.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
