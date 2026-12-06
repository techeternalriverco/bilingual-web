# Translate only post text on X: report

Brief: `briefs/2026-11-09/08-translate-only-post-text-on-x.md`
Base: `04a3a33ea15049e3eee50d5bb2bccc2fc24af1a2`
Head: `4a2fc55`
Outcome: done


## Specs

1. specs/2026-11-09/13-translate-only-post-text-on-x.md — merged 433bc0b (ff 36146dd); 0 fix rounds; no baseline smells; untested: live Chrome X check (backlog 2026-11-09-s-13-translate-only-post-t-01)
2. specs/2026-11-09/14-hide-identical-translations.md — merged e241dc7 (ff 4a2fc55); 0 fix rounds; no baseline smells; untested: real Chrome check (backlog 2026-11-09-s-14-hide-identical-transl-01)

## Decisions

- Split into two Specs along user-facing outcomes: X post-text collection (13) and identical-translation hiding (14); independent, both ≤3 Tickets.
- Site list is a storage-free module with hostname equal-or-dot-suffix matching (Brief Scope: subdomains; Acceptance 7 lookalikes).
- On listed sites the content selector replaces the translateRegions skip entirely (Brief Scope).
- Identical check compares against the collected own text, whitespace-collapsed; exact otherwise (Brief Scope, Out of scope fuzzy).

- Lint fix: Spec 14 Docs ripple adds Pending spinner, Retry, Hover lines.
- Lint decide: options-page region copy unchanged, added to Spec 13 Out of Scope (Brief Out of scope excludes options-page UI; copy stays accurate off X).

## Acceptance

1. pass: utils/site-content.ts maps x.com/twitter.com (+subdomains) to [data-testid="tweetText"]; page-translator X-markup test sends only post text.
2. pass: xThread test on x.com, twitter.com, mobile.x.com, www.twitter.com sends main, quoted, reply text.
3. pass: post text in aside collected; non-post header paragraph with header enabled not collected.
4. pass: article appended after toggle registers only its tweetText.
5. pass: popup and command both reach translator.toggle(); always-rule test on X sends only post text.
6. pass: hover over X display name translates it; toggle keeps it and does not resend.
7. pass: notx.com, x.com.example.org unmatched; collection unchanged there; region tests still pass.
8. pass: identical (whitespace-normalized) result inserts nothing, clears error/spinner, not resent; case/punctuation differences shown; translation-only original visible.
9. pass: docs/behavior.md Site content section and unchanged-translation rule, with ripple lines.
10. pass: pnpm compile exit 0; pnpm test 21 files / 414 tests.
11. manual: in real Chrome on an x.com post with replies and a quoted post, translations appear only under post, quoted, and reply text; names, handles, date, counts, buttons once and untranslated; scrolled-in replies same; Shift-hover on a name still translates (backlog 2026-11-09-s-13-translate-only-post-t-01, 2026-11-09-s-14-hide-identical-transl-01).
