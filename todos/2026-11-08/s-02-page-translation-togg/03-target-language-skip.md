Status: completed
# 03: Skip paragraphs already in the target language

**What to build:** Toggling no longer sends paragraphs that are already in the target language, so the user never pays to translate Chinese into Chinese. Before a paragraph is queued, a Language check asks an injectable detector for its language. The default detector uses `chrome.i18n.detectLanguage`. A paragraph is skipped when the detected language matches the target: primary language subtags compare equal (`en-US` matches `en`), except Chinese, where zh-TW matches `zh-TW`/`zh-Hant` and zh-CN matches `zh`/`zh-CN`/`zh-Hans`. When detection is unreliable, the paragraph is translated. The source language is never picked by the user.

**Source:** `specs/2026-11-08/02-page-translation-toggle.md` (User Stories 9, 10; Implementation Decisions: Language check, `docs/behavior.md`; Testing Decisions: Language check). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md` (Acceptance 7).

**Blocked by:** 01 (Alt+A translates the page's paragraphs and restores the original).

- [x] With a fake detector reporting the target language, the paragraph is not sent and gets no translation element.
- [x] Matching rule: `en-US` matches target `en`; `zh-Hant` and `zh-TW` match target `zh-TW`; `zh`, `zh-CN`, and `zh-Hans` match target `zh-CN`; `zh-Hans`/`zh-CN`/`zh` do not match `zh-TW`, and `zh-Hant`/`zh-TW` do not match `zh-CN`.
- [x] With a fake detector reporting unreliable detection, the paragraph is sent.
- [x] A page mixing English and target-language paragraphs sends only the English ones.
- [x] The default detector wraps `chrome.i18n.detectLanguage`; the controller takes the detector as an injected dependency so tests never need the real API.
- [x] `docs/behavior.md` records the target-language skip rule, including the Chinese special cases and the unreliable-detection rule.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — Language check matching tests, skip-on-match, translate-on-unreliable, and mixed-page tests pass, plus all existing tests.
- `grep -q 'zh-Hant' docs/behavior.md` — behavior doc records the skip rule.

## Validation results (2026-11-08)

- `pnpm compile` — pass.
- `pnpm test` — pass: 10 files, 113 tests (matching table incl. Chinese special cases and non-matches, reliable/unreliable/failing detector, `chrome.i18n.detectLanguage` wrapper, skip-on-match, all-in-target sends nothing, translate-on-unreliable, mixed page, saved target language).
- `grep -q 'zh-Hant' docs/behavior.md` — pass.
