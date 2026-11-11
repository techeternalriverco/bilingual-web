Status: completed
# 03: Lost verbatim links come back, exactly once

**What to build:** On every site and every translation path, when the model's reply loses or garbles the marker of a verbatim link (an @mention, #hashtag, $cashtag, or URL, as Brief 12 defines it), the translation still shows it as a link: on the first occurrence of its exact text outside any restored link, or, if that text is gone too, appended at the end after a space. A verbatim link never appears twice in one translation. Ordinary translated-text links and emoji keep Brief 12's behaviour.

Follow the Spec's Implementation Decisions exactly:

- **Link text on the item**: the link item stores `text`, the collector's unmarked, normalised link text (the same value used for the verbatim test), carried by the session's item snapshot; e.g. `@AnushElangovan`, or `https://arewearmyet.com` (the `aria-hidden` `https://` span is part of it).
- **Recovery**: after building a translation, for each safe (`http:`, `https:`, `mailto:`) verbatim link item not restored from an intact marker, in item order: (1) find the first occurrence of its exact `text` in a text node of the built translation that is not inside a restored link, and replace that occurrence with the link; only the exact text matches (`arewearmyet.com` alone does not match `https://arewearmyet.com`); (2) otherwise append a space and the link at the end. Earlier items claim earlier text.
- **Recovered link**: built exactly like a restored one: new `a` with `href`, `target`, `rel`, `class` copied when present; content a clone of the original's child nodes without `id`s.
- **At most once**: a repeated marker of an already restored verbatim link drops its inner content instead of leaving plain text; recovery never adds a link whose item was already restored. A garbled marker leaves its inner text as plain text (Brief 12), which recovery then turns into the link in place; but when that verbatim item was already restored from an intact marker elsewhere, the garbled marker's inner text is dropped too.
- **Ordinary links**: non-verbatim links with lost markers keep Brief 12's behaviour (inner text as plain text, or nothing) and are never appended. Emoji are not recovered.
- **Docs**: `docs/behavior.md` Insertion and restore: lost verbatim link recovery, at most once, ordinary links unchanged.

**Source:** `specs/2026-11-11/21-keep-mentions-and-urls-in-x-translations.md` (User Stories 5–10, 14, 15, 16; Implementation Decisions: Lost verbatim link recovery, At most once, Ordinary links, Missing-URL root cause, Docs; Testing Decisions: Marker dropped text kept, Marker and text dropped, Garbled and repeated markers, Ordinary link, Garbled next to intact, Restore). Brief: `briefs/2026-11-11/13-keep-mentions-and-urls-in-x-translations.md` (Acceptance 4, 5, 6, 7, 8, 10 lost-verbatim-link part).

**Blocked by:** 01 (X post text is one paragraph; the X fixtures depend on mentions being sent as markers).

- [x] Marker dropped, text kept (X `@AnushElangovan` fixture): `@AnushElangovan` in the reply becomes the link in place, with the original's attributes; exactly one link and no extra plain copy.
- [x] Marker and text dropped (X `@ASUS` fixture, URL): the link is appended at the end after a space, with the original's attributes and exact children (including the `aria-hidden` `https://` span).
- [x] A reply with only `arewearmyet.com` (no marker) does not match; the URL link is appended at the end.
- [x] Garbled marker and repeated marker: the verbatim link appears exactly once, as a link.
- [x] Garbled next to intact: a reply with a garbled and an intact marker for the same verbatim link shows its text once, as the link.
- [x] Unsafe `href` verbatim links are not recovered.
- [x] Ordinary link with a lost marker on a non-X `p` fixture: plain text or nothing, not appended.
- [x] Recovery runs on every path that inserts translations (toggle, hover, X re-translation).
- [x] Restore after each case leaves `body.innerHTML` byte-for-byte; an unchanged reply inserts nothing.
- [x] `docs/behavior.md` Insertion and restore describes lost verbatim link recovery.

**Validation results:**
- TDD: exact mention recovery failed before matching was added; missing URL tests failed before append recovery; repeated markers failed before duplicate content was dropped; four garbled-plus-intact cases failed before duplicate suppression. Each slice passed after its implementation.
- Targeted recovery, snapshot, and collector metadata checks: 36 passed.
- `pnpm compile`: passed.
- Required targeted suite: 332 passed across 2 files.
- Full suite: 650 passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip (100.44 kB).
- Documentation grep: recovery rule at line 202.
- Validator made no edits. Its observed backlog diff change was the intentional, separate backlog commit `96a50cc`, not an unexpected writer.
- Post-merge Chrome verification and missing-URL root-cause tracing are tracked as backlog record `2026-11-11-s-21-keep-mentions-and-url-01`; marker loss is not yet confirmed on live X.

**Review round 1 validation:**
- Added failing tests for unclosed duplicate verbatim markers before and after an intact marker, then preserved surrounding words while removing only the duplicate exact label.
- Added failing tests for mismatched garbled ids before and after an intact mention, then retained ordinary-link text instead of dropping it.
- All recovery checks passed (38 cases); `pnpm compile` passed.
- All affected Ticket tests passed: 362 tests across 4 files; full suite: 654 tests across 22 files.
- `pnpm check:zip` passed: valid Manifest V3 zip (100.50 kB). All four Ticket grep checks passed.
- Corrected the Paragraphs and Site content X-unit documentation and the display stylesheet comment.
- Reviewer baseline follow-ups recorded as backlog records `2026-11-11-s-21-keep-mentions-and-url-02` through `-06`, including the existing item-lookup follow-up reference. No Spec change was needed.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/paragraph-collector.test.ts utils/page-translator.test.ts` — item `text`, recovery, at-most-once, ordinary-link, and restore tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n -i "recover\|appended" docs/behavior.md` — the lost-verbatim-link rule is present.
