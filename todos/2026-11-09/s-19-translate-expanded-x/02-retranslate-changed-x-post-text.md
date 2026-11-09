Status: completed
# 02: Changed post text on X is re-translated in full

**What to build:** On X and Twitter hosts, when post text (`[data-testid="tweetText"]`) that already shows a translation changes, for example because "Show more" expanded it, its old translation, spinner, and inline error are removed at once and the full new text is sent as one request, whose translation replaces it. This works whether the translation came from page translation (toggle or `always`) or from hover while the page shows the original. The usual 300 ms spinner, inline error with Retry, cache, and identical-result rules apply. In translation-only mode the expanded original stays visible until the new translation arrives. Other sites never re-translate changed text. Restore removes everything, including re-translations, and leaves the original markup unchanged.

Follow the Spec's **Site content list** (re-translate flag), **Change detection**, **Re-translation**, **Non-X sites**, and **Restore** decisions:

- The X entry gains a re-translate flag, returned per host by the site content lookup.
- Change detection lives in the session, not the page run: on flagged hosts only, a `MutationObserver` on `document.body` (`childList`, `characterData`, `subtree`) starts with the session and disconnects when it ends, before inserted nodes are removed. Affected paragraphs are those the session has handled that match or sit inside `[data-testid="tweetText"]` and contain the mutation target. Own text is recomputed with the collector under the same rules as collection and hover, including the per-host excluded selector from Ticket 01; a re-translation happens only when it differs from the recorded text. The extension's own insertions and wrappers never trigger one.
- Re-translation cancels the pending timer, removes the translation, spinner, and inline error, and unmarks the paragraph through a new per-paragraph unmark in the page display (unwraps only that paragraph's translation-only wrappers and removes its translated attribute). It forgets the old request id so a stale result inserts nothing, records the new text, and requests it again through the normal session path.

This Ticket covers paragraphs whose first result was a translation or an error. Changes while the first request is pending, during its target-language check, or after an unchanged or target-language result are Ticket 03.

**Docs:** `docs/behavior.md` Site content (X re-translation), Hover translation (hover translations also re-translate on change), Dynamic content (changed post text on X; no re-translation elsewhere), Insertion and restore (restore covers re-translations), and the "at most once" lines in Viewport gating, Retry, and Hover translation, each gaining "except changed post text on X". The `Session` doc comment in the page translator gets the same exception.

**Source:** `specs/2026-11-09/19-translate-expanded-x-posts.md` (User Stories 3–8, 10–13; Implementation Decisions: Site content list, Change detection, Re-translation, Non-X sites, Restore, Docs; Testing Decisions: Page-run re-translation, Hover-only re-translation, Site content lookup, Spinner and error, Translation-only mode, Non-X, Own insertions, Restore). Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md` (Acceptance 8–13).

**Blocked by:** 01 (uses the per-host lookup and excluded selector; both edit the site content module and `docs/behavior.md`).

- [x] Site content lookup tests: X and Twitter hosts get the re-translate flag; other hosts do not.
- [x] On `x.com`, after page translation of a post, appending text nodes or replacing its children removes the old translation synchronously after the mutation callback, sends exactly one request with the full new text, and inserts its translation.
- [x] The same holds for a post translated by hover while the page shows the original.
- [x] A "Show more" link inside post text appearing or disappearing alone sends no request.
- [x] With fake timers, a slow re-translation shows a spinner after 300 ms; a failed one shows the inline error, and Retry sends the new text. A post whose first result was an error and whose text then changes is requested with the new text.
- [x] In translation-only mode, the expanded original is visible after the change until the new translation is shown, then hidden.
- [x] On a non-X host, changing an already translated paragraph's text sends no request.
- [x] On `x.com`, translating, showing errors and spinners, and switching display modes send no extra requests.
- [x] After a re-translation, restore leaves `body.innerHTML` as before the first translation, and later mutations send nothing.
- [x] `docs/behavior.md` and the `Session` doc comment state the X re-translation rule and its exceptions.

**Validation:**
- `pnpm test utils/site-content` — re-translate flag per host.
- `pnpm test utils/page-translator utils/page-display` — re-translation on X via page run and hover, spinner, error and Retry, translation-only, non-X, own insertions, restore, per-paragraph unmark.
- `grep -n "except changed post text on X" docs/behavior.md utils/page-translator.ts` — the exception is documented.
- `pnpm compile` — type check passes.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.
- Manual after merge (not a blocker for `completed`): on x.com, "Show more" shows no translation, and pressing it replaces the translation with one of the full expanded post (Brief Acceptance 14, second part).

**Validation results:** Site flag, expanded page translation, and translation-only reveal each exercised red → green at the Spec's pre-agreed seams. Site lookup: 8 passed. Page translator + display: 201 passed (11 expanded-post cases). `pnpm compile` passed. Full suite: 544 passed across 22 files. `pnpm check:zip` and documentation grep passed. Restore preserves host-expanded markup while removing extension state. Live x.com acceptance remains a post-merge manual check and will be recorded in backlog.
