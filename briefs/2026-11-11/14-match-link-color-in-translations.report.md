# Match link color in translations: report

Brief: `briefs/2026-11-11/14-match-link-color-in-translations.md`
Base: `ea9e528454c99000191269c30318c2a159542869`
Head: `73ff1d4`
Outcome: done
Version: . 0.6.1

## Steps
- [x] 1 Start
- [x] 2 Cut Specs
- [x] 3 Lint
- [x] 4 Commit
- [x] 5 Ship
- [x] 6 Verify
- [x] 7 Release
- [x] 8 Report
- [x] 9 Push
- [x] 10 Close

## Specs

1. specs/2026-11-11/22-match-link-color-in-translations.md — merged da78418 (status 5f70f56); 0 fix rounds; no baseline smells; untested: real Chrome on X and non-X (backlog s-22-01)

## Decisions

- One Spec (~2 Tickets: computed color on copied links incl. grey/dashed; docs + path coverage).
- Root cause from X's live markup in Brief 13: X colours mention/URL links with an inline `style="color: …"` on the `a`; copyLink copies only href/target/rel/class, so the copy inherits body colour (Brief Acceptance 4).
- Fix: read the live original link's computed `color` when the session snapshots the paragraph (before cloning) and set it on the copied link as inline `color` with `important` priority, so it beats the grey style's `!important` rule (Brief Scope: grey keeps link colour). No site colour hardcoded (Brief Out of scope).
- Copy only colour, not the whole style attribute (Brief Out of scope: no other visual properties).
- Lint (jsdom verified: inline and stylesheet colours compute; detached clone gives ""; inline important wins inside grey span).
- Lint fix 1: colour read only from live element on first snapshot (page run at register time), later snapshots keep item.color.
- Lint fix 2: `important` kept for host `!important` link rules; grey targets the span so it never needed overriding.
- Lint fix 3: exact git grep validation for Acceptance 6 excluding tests/fixtures/docs.
- Lint decide 4 -> (a): accept snapshot limits (:hover, :visited, theme change) and document them (covers all Acceptance at least risk).
- Release: . 0.6.0 -> 0.6.1 PATCH (fixes links not looking like links, nothing else changed; versioning.md PATCH); commit 73ff1d4.

## Acceptance

Checks at HEAD: `pnpm compile` exit 0; `pnpm test` 664/664; `pnpm check:zip` valid MV3 zip; Acceptance 6 grep: no match.

1. manual — on x.com, translate the @dexhorthy post; @aiDotEngineer and @lucasmeijer in the translation have the same computed color as in the original, in both display modes (backlog s-22-01).
2. manual — on a non-X page with site-coloured links, translated ordinary and URL links match their originals (jsdom-covered: "matches stylesheet-colored ordinary and URL links").
3. manual — with Grey text style, non-link translation text is grey and links keep the original colour (jsdom-covered).
4. pass — live X `@ASUS` fixture (Brief 13 capture, inline `style="color: …"` on the `a`) gives translated links the original's computed colour; snapshotParagraph reads live colour, copyLink sets it with important priority. Root cause rests on the Brief 13 live capture.
5. pass — grey style: span is rgb(128,128,128), links equal original colour, both modes; dashedUnderline keeps colour.
6. pass — `git grep "29, 155, 240"` outside tests/fixtures/docs: no match.
7. pass — docs/behavior.md Insertion and restore (colour rule + snapshot limits) and Translation styles.

Out of scope findings: none (only `color` copied; no settings; non-link text, spinner, error unchanged).
