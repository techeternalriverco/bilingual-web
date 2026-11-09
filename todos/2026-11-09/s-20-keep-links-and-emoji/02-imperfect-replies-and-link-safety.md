Status: completed
# 02: Imperfect replies still show a translation, and script links are never copied

**What to build:** When the model's reply loses, repeats, reorders, or garbles link markers, the translation is still inserted with no error and no retry: every intact marker becomes its link, broken markers leave their inner text as plain text, and no marker syntax shows on the page. A link whose `href` resolves to a protocol other than `http:`, `https:`, or `mailto:` (such as `javascript:`) is never copied as a live link; its content is inserted as plain text. Reply text that looks like HTML is always inserted as text.

Follow the Spec's Implementation Decisions exactly:

- **Imperfect replies**: a repeated marker after its first use, an unknown id, an unpaired opening or closing link marker, or a malformed marker yields its inner text as plain text and drops the marker syntax; a missing marker simply does not appear. An opening marker with no closing one ends at the end of the text. Nothing is retried; no error is shown. The same rules apply to `<eN/>` once Ticket 03 adds emoji items (an unknown `<eN/>` id here is dropped).
- **Link safety**: check the resolved URL protocol of the original `href`; only `http:`, `https:`, `mailto:` are copied.
- **Docs**: `docs/behavior.md` Insertion and restore (imperfect-reply rule, link safety).

**Source:** `specs/2026-11-09/20-keep-links-and-emoji-in-translations.md` (User Stories 10, 11, 16; Implementation Decisions: Building the translation — Imperfect replies, Link safety; Testing Decisions: Imperfect replies, Safety). Brief: `briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md` (Acceptance 6, 11 imperfect-reply part).

**Blocked by:** 01 (builds on its marker parser and translation builder).

- [x] Dropped, repeated, unknown-id, unpaired opening, unpaired closing, and malformed link markers each insert a translation with no error, no second `translate` request, and no literal marker text; intact markers in the same reply still become links.
- [x] An opening marker with no closing one wraps the text up to the end of the reply.
- [x] A `javascript:` link is inserted as plain text, not as an `a`.
- [x] Reply text containing HTML such as `<b>x</b>` is inserted as text, not markup.
- [x] `docs/behavior.md` Insertion and restore describes the imperfect-reply rule and link safety.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/page-translator.test.ts` — imperfect-reply and safety tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n -i "javascript:\|imperfect\|malformed" docs/behavior.md` — the rules are present.

## Validation results

- Spec-agreed seam: page translator inserted DOM and translate boundary. Red observed for unknown/unpaired/malformed markers and unsafe links before implementation.
- `pnpm compile`: passed.
- `pnpm test utils/page-translator.test.ts`: 221 passed.
- `pnpm test`: 583 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Documentation grep and `git diff --check`: passed. Independent review follows implementation.

## Review round 1 validation

- Truncated marker tokens no longer consume following words. Unsafe links now build the same content as safe links without an anchor, preserving emoji and hidden verbatim child spans. Observed each regression test fail before its fix.
- `pnpm compile`: passed.
- All Ticket-specific test files run together (collector, page translator, translation service, page display): 338 passed across 4 files.
- `pnpm test`: 605 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- All four documentation grep commands and `git diff --check`: passed.
- Retained marker-grammar and item-lookup/id-allocation duplication recorded as backlog `2026-11-09-s-20-keep-links-and-emoji-02` and `2026-11-09-s-20-keep-links-and-emoji-03`.
