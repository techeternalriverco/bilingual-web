Status: completed
# 02: A blank line separates body paragraphs from their translations in bilingual mode

**What to build:** In bilingual mode, the translation of a `p`, `div`, `blockquote`, or `figcaption` paragraph starts one blank line (about one line height) below its original, so the reader can see where the original ends. Translations of `li`, `td`, `th`, `dt`, `dd`, and `h1`–`h6` keep their current tight spacing, translation-only mode adds no gap, spinners and inline errors keep their spacing, and switching the mode applies the change live. Restore leaves no trace.

Follow the Spec's Implementation Decisions exactly:

- **Blank line**: the injected stylesheet adds `margin-top: 1lh !important` to `[data-bilingual-web-translation]` only when the root's mode is `bilingual` and the translation's parent is `p`, `div`, `blockquote`, or `figcaption`, using direct-child selectors such as `html[data-bilingual-web-mode="bilingual"] :is(p, div, blockquote, figcaption) > [data-bilingual-web-translation]`. A mode change applies live through the existing root attribute.
- **Docs**: `docs/behavior.md` Display modes (the blank line in bilingual mode for the four tags) and Translation styles (the None style's "no visual change beyond their own line" also allows the bilingual blank line).

**Source:** `specs/2026-11-09/18-keep-line-breaks-in-translations.md` (User Stories 7–10, 12, 13; Implementation Decisions: Blank line, Docs for Display modes/Translation styles; Testing Decisions: Blank line, Restore). Brief: `briefs/2026-11-09/11-keep-translation-layout-and-expanded-posts.md` (Acceptance 5, 6, 12, 13 blank-line part).

**Blocked by:** 01 (both change the injected stylesheet and `docs/behavior.md`; doing them in order avoids conflicting edits).

- [x] In bilingual mode, a translation under a `p`, `div`, `blockquote`, and `figcaption` has a non-zero computed `margin-top` from the stylesheet (jsdom resolves `1lh`, for example `18.4px` under a `p`).
- [x] Translations under `li`, `td`, and `h2` have computed `margin-top` `0px` in bilingual mode.
- [x] In translation-only mode, no translation has the added margin; switching mode switches it live.
- [x] Spinners and inline errors keep their current spacing.
- [x] Restore leaves `body.innerHTML` unchanged.
- [x] `docs/behavior.md` describes the blank line in Display modes and Translation styles.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/page-display.test.ts utils/page-translator.test.ts` — blank-line, mode switch, and restore tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the extension zip builds and passes its check.
- `grep -n "1lh\|blank line" docs/behavior.md utils/page-display.ts` — the stylesheet rule and doc entries are present.
- Manual after merge (not a blocker for `completed`): on x.com, a multi-paragraph post translates with its paragraph breaks and a blank line before the translation (Brief Acceptance 14, first part).

## Validation results

- TDD at the Spec-approved display/computed-style seam: the four body-tag cases failed with `margin-top: 0px` before implementation, then passed with a one-line-height gap (`24px` for an explicit `24px` line height). All tight-spacing tags, mode switching, and pending/error exclusions pass.
- Page translator integration covers line breaks and live spacing through toggle, `always`, dynamic content, hover, and Retry; each path restores the original markup unchanged.
- Independent validator: `pnpm compile` — passed (exit 0).
- `pnpm test utils/page-display.test.ts utils/page-translator.test.ts` — passed, 186 tests across 2 files (exit 0).
- `pnpm test` — passed, 529 tests across 22 files (exit 0).
- `pnpm check:zip` — passed; valid Manifest V3 zip (exit 0).
- Documentation/stylesheet grep — passed (exit 0).
- Post-merge real Chrome/x.com verification is recorded as backlog `2026-11-09-s-18-keep-line-breaks-in-t-01` (commit `2b9a89f`). No live-browser result is claimed.
- Review is delegated to the pipeline Review Agent after this Ticket is committed.
