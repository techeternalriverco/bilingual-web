Status: completed
# 03: Fall back to generic collection when the X rule matches nothing

**What to build:** On X hosts, if X changes its markup again so that the X rule finds nothing, a page run still translates the page. Every page run on an X host (page toggle, keyboard command, floating button, `always` rule) starts with the X rule, as today, including content added later. If 5 seconds (5000 ms) after the run starts no element under `document.body` has matched the X `selector` at any point in the run, the run switches once, one way, to the generic collection for the rest of its life, exactly as on a site outside the built-in list: fixed block-tag paragraphs under `document.body`, the page-region skip from the run's `translateRegions` snapshot, viewport gating, and content added later. Once any X unit has matched, the run never switches. A run in fallback never switches back. Hover, X change detection (`retranslateChangedText`), and display unit marking keep using the X rule unchanged. Restore and toggling again start a new run that decides afresh; a stopped run cancels its pending switch. `docs/behavior.md` describes the fallback.

**Source:** `specs/2026-12-02/24-translate-posts-and-articles-on-the-new-x.md` (User Stories 18–20, 23; Implementation Decisions: Generic fallback, Unchanged, Docs; Testing Decisions: Fallback, Switch timing, Restore). Brief: `/Users/lesterlee/Alchemist/laboratory/briefs/bilingual-web/Translate Posts and Articles on the New X.md` (Acceptance 4).

**Blocked by:** None (can start immediately). Run it after 02 in filename order: it shares `docs/behavior.md` sections with 01 and 02.

- [x] With fake timers, on an `x.com` page with text in ordinary block elements and no element matching the X rule: nothing is sent before 5 seconds; after 5 seconds the text has been sent by the generic rules, and a `nav` or `header` region is skipped as on an unlisted site.
- [x] On the same host with at least one X unit present, non-unit text is not sent, before or after 5 seconds.
- [x] X units added within 5 seconds of the run start (empty body at toggle) keep the run on the X rule for good.
- [x] Units added after the switch are collected by the generic rules.
- [x] Restoring before 5 seconds cancels the switch (nothing is sent afterwards); after restore, a new toggle with X units present uses the X rule.
- [x] Restore after fallback leaves `body.innerHTML` byte-for-byte.
- [x] `docs/behavior.md` Site content describes the 5-second generic fallback, the sentence that the X selector decides alone and `translateRegions` is ignored now says "except in fallback", and Page regions says it also applies to an X run in fallback.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts utils/site-content.test.ts`: fallback, no-switch-with-units, switch-timing, added-after-switch, restore-cancels, and restore-byte-for-byte tests pass.
- `grep -n -i 'fallback' docs/behavior.md`: the fallback is documented.

**Validation results:** Typecheck passed; all 339 targeted tests passed, including 8 fake-clock fallback cases. The documentation check passed. The initial tracer failed to translate after five seconds before the fallback was added. A second tracer found that a generic paragraph later matching X could re-send on the extension's own DOM insertion; comparing X text to an X-text baseline prevents that false change while preserving re-translation on a genuine host edit.
