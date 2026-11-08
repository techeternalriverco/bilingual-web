Status: completed
# 04: Target language selection

**What to build:** On the options page, the user sees a target language selector defaulting to Traditional Chinese (zh-TW), chooses another language from a fixed list shown with human-readable names, and the choice persists.

**Source:** `specs/2026-11-08/01-extension-shell-and-settings.md` (User Stories 11, 12; Implementation Decisions: Target language choices, Settings module; Testing Decisions: Options and popup). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`.

**Blocked by:** 02 (Settings module, API key entry, and no-key popup prompt).

- [x] The selector offers a fixed list of at least zh-TW, zh-CN, en, ja, ko, es, fr, de, each shown with a human-readable name; stored values are the BCP 47 codes.
- [x] With no saved value, zh-TW is selected.
- [x] Choosing a language persists it through the settings module; reopening the options page shows it selected.
- [x] `docs/behavior.md` lists the available target language codes.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — React Testing Library tests cover the default zh-TW selection, the presence of the required language codes with readable names, and persisting a changed language.
- `grep -q 'zh-CN' docs/behavior.md` — behavior doc lists the language choices.
- `pnpm zip && unzip -p .output/*-chrome.zip manifest.json | jq -e '.manifest_version == 3'` — build still produces a valid zip.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 26 passed; target language tests cover the default zh-TW selection, the eight required codes with readable names, and persisting a changed language across a reopen.
- `grep -q 'zh-CN' docs/behavior.md` — passed.
- `pnpm zip && unzip -p ... | jq -e '.manifest_version == 3'` — `true`.
