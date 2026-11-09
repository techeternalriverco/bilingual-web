Status: completed
# 04: Links and emoji survive every translation path, translation-only mode, and restore

**What to build:** Links and emoji images are preserved on every translation path: page toggle, an `always` rule, content added later, hover, Retry, and X re-translation of expanded post text. In translation-only mode the translation's links and emoji stay visible and clickable while the original is hidden. Restore removes every inserted translation with its copied links and emoji, leaving `body.innerHTML` byte-for-byte as before.

Follow the Spec's Implementation Decisions exactly:

- **Session state**: insertion uses the items the session stored for the text it sent, even if the page changed meanwhile; Retry resends with those items. The X change detection passes the whole `Paragraph` from recomputing it and still compares only the marked `text`. Hover passes the collector's `Paragraph`.
- **Display**: no stylesheet change; inserted links and images live inside the translation span, so they are never collected and restore removes them with it.
- **Docs**: `docs/behavior.md` Display modes (links and emoji visible and clickable in translation-only mode), and any path-specific wording the earlier Tickets left out.

**Source:** `specs/2026-11-09/20-keep-links-and-emoji-in-translations.md` (User Stories 12, 13, 15; Implementation Decisions: Session state, Display, Docs for Display modes; Testing Decisions: Paths, Translation-only mode, Restore). Brief: `briefs/2026-11-09/12-keep-links-and-emoji-in-translations.md` (Acceptance 7, 8, 10, 12 manual).

**Blocked by:** 03 (path tests cover both links and emoji).

- [x] A link and an emoji image are preserved via toggle, `always`, content added later, hover, Retry, and X re-translation after expansion (one test per path).
- [x] In translation-only mode, the translation's link and copied emoji image have computed `display` not `none` while the original is hidden, and a click on the link is not prevented by the extension (`defaultPrevented` false).
- [x] After translating paragraphs with links and emoji, restore leaves `body.innerHTML` byte-for-byte as before.
- [x] `docs/behavior.md` Display modes states that translation links and emoji are visible and clickable in translation-only mode.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/page-translator.test.ts utils/page-display.test.ts` — path, translation-only, and restore tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n -i "clickable" docs/behavior.md` — the Display modes rule is present.
- Manual after merge (not a blocker for `completed`): on x.com, the DHH post mentioning `@AnushElangovan` shows it as a blue link in the translation that opens the profile; a post with emoji (including a bare ❤) shows the same emoji; a URL link looks like the original (Brief Acceptance 12). Record as backlog if not verified.

## Validation results

- Spec-agreed seam: page translator requests/DOM, including every entry path and display/restore. Red observed for live host mutations during pending replies, Retry, and viewport waits before snapshot implementation.
- One path test each for toggle, always, added content, hover, Retry, and X expansion; all passed with both a link and emoji.
- Both display modes restore body markup byte-for-byte; computed styles and unprevented ordinary link clicks passed, with no forwarding to source listeners.
- `pnpm compile`: passed.
- `pnpm test utils/page-translator.test.ts utils/page-display.test.ts`: 252 passed.
- `pnpm test`: 598 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Documentation grep and `git diff --check`: passed.
- Manual Chrome/X validation was not run; recorded as backlog `2026-11-09-s-20-keep-links-and-emoji-01`. Independent review follows implementation.

## Review round 1 validation

- Session and page-run maps now consistently use `paragraphsByElement`; path, snapshot, display, and restore regressions remain green.
- `pnpm compile`: passed.
- All Ticket-specific test files run together (collector, page translator, translation service, page display): 338 passed across 4 files.
- `pnpm test`: 605 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- All four documentation grep commands and `git diff --check`: passed.
- Retained marker-grammar and item-lookup/id-allocation duplication recorded as backlog `2026-11-09-s-20-keep-links-and-emoji-02` and `2026-11-09-s-20-keep-links-and-emoji-03`.
