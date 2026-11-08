Status: ready_for_agent
# 03: Options page note about where the key lives and the OpenRouter credit limit

**What to build:** Under the API key field on the options page, the user sees: "Your key is stored only in this browser on this computer. Set a credit limit on this key at OpenRouter so a leaked key can't spend much." followed by a link "Manage your OpenRouter keys" to `https://openrouter.ai/settings/keys`, opening in a new tab (`target="_blank"`, `rel="noopener noreferrer"`). The copy lives in the messages module with the rest of the UI text, in English.

**Source:** `specs/2026-11-08/06-keep-api-key-out-of-pages.md` (User Stories 12, 13; Implementation Decisions: Options note; Testing Decisions: Options page). Brief: `briefs/2026-11-08/02-keep-api-key-out-of-pages.md` (Acceptance 5).

**Blocked by:** None (can start immediately).

- [ ] The options page renders the note text next to (under) the API key field.
- [ ] The link has text "Manage your OpenRouter keys", `href` `https://openrouter.ai/settings/keys`, `target="_blank"`, and `rel="noopener noreferrer"`.
- [ ] The note and link text come from the messages module.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test` — new options-page test (each criterion above, via Testing Library) passes, plus all existing tests.
- `pnpm check:zip` — the extension builds and zips.
