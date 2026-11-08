Status: completed
# 03: Searchable OpenRouter model dropdown

**What to build:** On the options page, the user sees a model dropdown filled from OpenRouter's public models endpoint, types to filter it by model id or name (case-insensitive substring), picks a model, and the choice persists. With nothing chosen it shows `openai/gpt-6-luna`. If the model list fails to load, the dropdown still shows the saved (or default) model and an inline note "Couldn't load the model list. Your saved model is kept."

**Source:** `specs/2026-11-08/01-extension-shell-and-settings.md` (User Stories 6, 7, 8, 9, 10; Implementation Decisions: Model list, Settings module, UI copy; Testing Decisions: Options and popup). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`.

**Blocked by:** 02 (Settings module, API key entry, and no-key popup prompt).

- [x] The options page fetches OpenRouter's public models endpoint and lists the returned models.
- [x] Typing filters the list by case-insensitive substring match on model id and model name.
- [x] With no saved model, the selected model is `openai/gpt-6-luna`.
- [x] Choosing a model persists it through the settings module; reopening the options page shows it selected.
- [x] When the fetch fails (rejected or non-OK response), the dropdown shows the saved or default model and the failure note from the messages module, with the exact Spec copy, and the saved model is unchanged.
- [x] All tests stub `fetch`; no test touches the network.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — React Testing Library tests with stubbed `fetch` cover list rendering, search filtering on id and name, the default model, persisting a chosen model, and the fetch-failure fallback.
- `pnpm zip && unzip -p .output/*-chrome.zip manifest.json | jq -e '.manifest_version == 3'` — build still produces a valid zip.

**Validation results (2026-11-08):**
- `pnpm compile` — passed.
- `pnpm test` — 23 passed; model dropdown tests cover list rendering from the models endpoint, filtering on id and on name, the default `openai/gpt-6-luna`, persisting a chosen model (mouse and keyboard) and reopening, and the fallback for a rejected and a non-OK response (saved and default model). A global `fetch` stub in `vitest.setup.ts` rejects any unstubbed request, so no test touches the network.
- `pnpm zip && unzip -p ... | jq -e '.manifest_version == 3'` — `true`.
