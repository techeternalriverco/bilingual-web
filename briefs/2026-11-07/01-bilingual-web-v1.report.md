# bilingual-web v1: report

Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`
Base: `af1d55fd0d1060781abef5aa7ec98029b783f984`
Head: `08cab0d`
Outcome: done

## Specs

1. `specs/2026-11-08/01-extension-shell-and-settings.md` (Acc 1,2,3): merged, merge d22d64d (dev 17a3004). Smells (backlog): 05 duplicated cancellation flag, 06 targetLanguage primitive. Untested (backlog): Load unpacked, key survives restart, live models fetch, overlapping saves, save-failure error. Crewmate decisions: content script matches narrowed to openrouter.ai until Spec 02; options opens in tab; keyboard combobox; language shown 'Name (code)'.
2. `specs/2026-11-08/02-page-translation-toggle.md` (Acc 4,7,10,12,15 manual): merged, merge 103366e (dev 07d458c), 128 tests. Smells (backlog 07-09): language-code primitive, messaging divergent change, TranslateButton effect w/o cancellation guard. Untested (backlog 01-06,10): live Alt+A with real key (Acc 15), popup on live/chrome:// pages, real detectLanguage zh codes, MV3 worker shutdown mid-queue, detection cost on huge pages, all-batches-fail toggle state, toggle reject popup state.
3. `specs/2026-11-08/03-lazy-dynamic-and-cache.md` (Acc 5,6,11): merged, merge 0635342 (dev 5e78596), 147 tests. Smells (backlog 06-08): divergent change in startRun and TranslationService.translate, duplicated code in debounced batcher. Untested (backlog 01-05): SPA in-place text edits, removed paragraphs retained on long scroll, duplicate texts paid twice in flight, mixed-batch cache hits wait for misses, no real-browser checks.
4. `specs/2026-11-08/04-display-modes-and-errors.md` (Acc 8,13): merged, merge 38637a9 (dev 4345e96), 190 tests. Smells (backlog 01-05): duplicated popup selects, failure-type switches x3, owned data- attrs split, insertError/insertTranslation repeat, displayOptions middle man. Untested (backlog 06-07): live-page styles/modes/errors/Retry, translation-only text wrappers on React/Vue pages.
5. `specs/2026-11-08/05-hover-and-site-rules.md` (Acc 9,14): merged (dev 08cab0d). Smells (backlog 03-05): duplicated editable selector, createPageTranslator divergent change, 'unavailable' primitive. Untested (backlog 01,02,06): live hover Shift/Alt/Ctrl, site rules across restart, popup blank if storage hangs. Planning decision: hover keeps page state 'original'; popup disabled state follows the rule reported for the open page.

## Decisions

- Brief has no References section and repo has no `docs/`; Specs rest on the Brief alone. (Brief; repo tree at Base)
- Specs live in repo-root `specs/2026-11-08/`: no other `specs/` directory or convention exists. (to-spec SKILL.md; repo tree)

- Split into 5 Specs along user-facing outcomes to keep each at 5 Tickets or fewer. (to-spec Process step 3)
- Toolchain: WXT + TypeScript + pnpm, React only in popup/options. (Brief Scope: Browser and stack)
- OpenRouter calls and the 4-request limit live in the background service worker, global across tabs; content scripts cannot reliably fetch cross-origin. (Brief Scope: Requests; MV3 content-script CORS)
- Cache in IndexedDB at the extension origin, keyed by hash(text+model+target). (Brief Scope: cache survives reload)
- Source-language skip uses chrome.i18n.detectLanguage behind an injectable detector. (Brief Scope: Target language)
- Hover translation gets an on/off setting, default on, because Acceptance 9 says "with hover translation on". (Brief Acceptance 9)
- Mode/style set in popup apply live and persist as global defaults. (Brief Scope: Popup contents)
- Site rules keyed by hostname, three-way default/always/never. (Brief Scope: Triggers)
- Lint: applied all 12 fix findings (deps, permissions/matches, no-content-script popup state, body-only tag-list paragraphs, general lang-subtag rule, concrete numbers 200px/100ms/60s, extra error types, English copy in a messages module, .gitignore, Acc 15 manual, Spec 03 updates Spec 02 tests, byte-for-byte restore). (spec-lint run)
- Lint decide 4: translation appended as paragraph's last child; translation-only hides original child nodes. Best fits "sits directly under its original paragraph" and valid DOM in li/td. (Brief Goal)
- Lint decide 8: Retry re-sends only the pressed paragraph. (Brief Acceptance 13 "re-sends only those paragraphs")
- Lint decide 12: hover does not change page state; site-rule change applies from next load. (Brief Scope: Triggers "applied when a page loads")
- Lint decide 16: Spec 01 creates `docs/behavior.md`; each Spec updates it. (AGENTS.md Project Context)
- Spec 02 Crewmate note (div translation lands after nested p; inline code text omitted from source): kept as written, no Spec revision. Both follow the Spec; inline code exclusion follows Brief Scope "Code ... never translated". (Brief Scope: What gets translated)
- Spec 03 Crewmate additions accepted: cache failure degrades to cache misses (translation still works), and batches go in visibility order. Both serve the Brief's Goal without touching Scope or Acceptance. (Brief Goal; Acceptance 5, 11)
- Spec 04 Crewmate decision accepted: translation-only keeps nested blocks and excluded content (inline code) visible, hides other inline elements including images. Code stays visible because it is never translated. (Brief Scope: Display, What gets translated)

## Acceptance

Checks at 08cab0d: `pnpm compile` ok, `pnpm test` 243/243, `pnpm check:zip` valid MV3 zip.

1. manual: `pnpm zip` builds `.output/bilingual-web-0.1.0-chrome.zip` with a valid MV3 manifest. Check: unzip, "Load unpacked" at `chrome://extensions`, no manifest errors.
2. pass: popup shows the no-key prompt linking to options; toggle, hover, and service all refuse without a key (popup, service, hover, site-rule tests).
3. pass: key in `chrome.storage.local`; model list from OpenRouter, id/name search, default `openai/gpt-6-luna`; target default zh-TW (options, ModelPicker, TargetLanguageSelect tests). Real browser restart not exercised.
4. pass: Alt+A command and popup send the same toggle; translation appended as last child; restore is byte-for-byte (page-translator, popup, messaging tests).
5. pass: IntersectionObserver (`rootMargin: 200px 0px`) gates batching ("never sends a paragraph that is not reported intersecting").
6. pass: MutationObserver registers appended paragraphs and sends them once visible.
7. pass: exclusion selector covers code, pre, .notranslate, [translate="no"], input, textarea, select, contenteditable; zh-TW paragraphs skipped (paragraph-collector, target-language tests).
8. pass: translation-only hides originals; grey `#808080`, dashed underline, none differ in computed style. Check visually on a live page.
9. manual: Shift/Alt/Ctrl switching passes in jsdom tests. Check: on live Chrome, Shift hover translates one paragraph; switch to Alt in options; Shift stops, Alt works (watch for macOS Option side effects).
10. pass: batches capped at 20 paragraphs / 2,000 characters; one shared limiter of 4 across tabs (batcher, service tests).
11. pass: SHA-256(text, model, target) cache in extension IndexedDB; repeated paragraph served after a simulated reload with no fetch.
12. pass: system prompt asks for Taiwan vocabulary and punctuation and includes the page title as context (translation-prompt test).
13. pass: 401/403 and network errors show inline error with Retry; Retry re-sends only that paragraph (retry tests).
14. pass: `always` translates on load, `never` blocks toggle (incl. Alt+A) and hover; rules saved per hostname in storage.local (site-rule tests). Real restart not exercised.
15. manual: Check: translate a live English site with a real OpenRouter key; translations read naturally in Taiwan usage with full-width punctuation.

Out of scope: no findings.
