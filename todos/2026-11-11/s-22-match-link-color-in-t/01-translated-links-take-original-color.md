Status: completed
# 01: Translated links take the original link's color

**What to build:** On every site, every link the extension inserts into a translation (restored from a marker, recovered in place, or appended at the end) shows the same color as the original link on the page. On X, translated @mentions, #hashtags, $cashtags, and URLs are X's link blue like the original post text; on other sites, ordinary translated links and URL links match their originals' site-defined color. This holds on every translation path (page toggle, `always`, content added later, hover, Retry, X re-translation after expansion) and in both bilingual and translation-only modes. Restore leaves the page exactly as before.

Follow the Spec's Implementation Decisions exactly:

- **Root cause**: X colors mention and URL links with an inline `style="color: …"` on the `a`; copied links take only `href`, `target`, `rel`, and `class`, so they lose it.
- **Color source**: the link item gains an optional `color`, the original link's computed `color`, read only while the element is live. The first snapshot of a paragraph reads it (`item.color ?? getComputedStyle(item.element).color`); later snapshots keep `item.color` and never read a detached clone. Page translation reads it when the page run registers the paragraph; hover and X change detection read it at the first snapshot of the live paragraph; Retry reuses the stored item.
- **Applying it**: every built translation link gets `style.setProperty('color', value, 'important')`. No other style property is copied; the original `style` attribute is not copied. Empty stored color sets nothing.
- **No hardcoded colors**: no site color value in shipped source; fixtures and tests only.
- **Docs**: `docs/behavior.md` Insertion and restore: copied links take `href`, `target`, `rel`, `class`, plus the original link's computed color as an inline color; state the known limits (snapshot color, `:hover` at hover time, no `:visited`, theme change after translation).

**Source:** `specs/2026-11-11/22-match-link-color-in-translations.md` (User Stories 1–4, 7–12; Implementation Decisions: Root cause, Color source, Applying it, No hardcoded colors, Restore, Docs Insertion and restore, Known limits; Testing Decisions: X, Non-X, Paths, Translation-only, Restore, Source check, Page-run color). Brief: `briefs/2026-11-11/14-match-link-color-in-translations.md` (Acceptance 1, 2, 4, 6, 7 Insertion part).

**Blocked by:** None (can start immediately).

- [x] X live `@ASUS` fixture: the translated `@ASUS` and URL links' computed `color` equals the original links' computed `color` (expected value read from the original, not hardcoded in the assertion).
- [x] Non-X: an ordinary link and a URL link colored by a page `<style>` rule (not inline) produce translated links whose computed color equals their originals'.
- [x] A recovered (appended) verbatim link is colored like its original.
- [x] Toggle, `always`, added content, hover, Retry, and X re-translation after expansion each produce colored links.
- [x] Page-run color: a toggled paragraph's translated link has the original's color (guards against reading a detached clone).
- [x] Translation-only mode: the translated link's color equals the hidden original's.
- [x] Non-link translation text, spinners, and errors are unchanged.
- [x] Restore after each case leaves `body.innerHTML` byte-for-byte.
- [x] No X color value appears in shipped source.
- [x] `docs/behavior.md` Insertion and restore describes the link-color rule and its known limits.

**Validation:**
- `pnpm compile`: type check passes.
- `pnpm test utils/page-translator.test.ts utils/paragraph-collector.test.ts`: link-color tests for X, non-X, recovery, every path, translation-only, page-run color, and restore pass.
- `pnpm test`: the full suite passes.
- `pnpm check:zip`: the extension zip builds and passes its check.
- `! git grep -n "29, 155, 240" -- ':!*.test.ts' ':!utils/testing/**' ':!docs' ':!briefs' ':!specs' ':!todos'`: exits 0 (Brief Acceptance 6).
- `grep -n -i "computed color\|inline color" docs/behavior.md`: the Insertion and restore link-color rule is present.

## Validation results

- Pre-agreed seam: inserted DOM and computed styles through `createPageTranslator`, using the fake IntersectionObserver and translation-service boundary stub specified by the Spec.
- TDD: the new live ASUS mention/URL color test failed first (copied browser-default blue instead of the original inline color), then passed after live snapshot capture and inline color application.
- `pnpm compile`: passed.
- `pnpm test utils/page-translator.test.ts utils/paragraph-collector.test.ts`: 342 tests passed.
- `pnpm test`: 660 tests passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 zip.
- Spec source-color grep: passed, no hardcoded X color in shipped source.
- Documentation grep and `git diff --check`: passed.
- Coverage includes all six entry paths, stylesheet-colored ordinary and URL links in both display modes, host `!important` rules, in-place/appended recovery, first-snapshot stability during viewport waits/pending requests/Retry, color-only style copying, and byte-for-byte restore. Existing spinner, error, and non-link behavior tests pass unchanged.
- Manual Brief Acceptance 1–3 is explicitly scheduled after merge; live browser verification is not claimed here.
