Status: completed
# 01: The options page offers four page-region switches, saved as `translateRegions`

**What to build:** The options page shows a group of four checkboxes under the visible heading "Translate these page regions too": Header, Footer, Navigation, Sidebar, all unchecked by default, with the hint "Off by default: page translation skips the site's header, footer, menus, and sidebars. Hover translation always works." Each change saves at once, like the hover settings, and the saved choices show again after reopening the options page. The choices are stored as the setting `translateRegions` and delivered to content scripts as part of `PageSettings`. Page translation does not act on the setting yet; that is Ticket 02.

Follow the Spec's Implementation Decisions exactly:

- **Settings:** `translateRegions: { header: boolean; footer: boolean; navigation: boolean; sidebar: boolean }`, default all `false`, in the storage-free settings values (so it is part of `PageSettings`; no API key involved). `withDefaults` deep-merges `translateRegions` with `DEFAULT_SETTINGS.translateRegions`, so `getSettings`, `watchSettings`, and `toPageSettings` always yield all four booleans even from a partial stored object. A new `saveTranslateRegion(region, include)` merges one key into the stored `translateRegions` inside the serialized read-modify-write (like `saveSiteRule`), so two quick checkbox changes both survive; the options page calls it per checkbox.
- **Validation:** `isPageSettings` requires `translateRegions` to be an object with four boolean fields; a reply or push without it is rejected like any other invalid `PageSettings`.
- **Copy:** English copy in the messages module, following the `hoverModifierNames` `satisfies Record<…>` pattern (keys such as `translateRegionsLabel`, `translateRegionNames`, `translateRegionsHint`). "Page regions" is only the name in docs and code; the only visible heading is "Translate these page regions too".
- **Docs:** `docs/behavior.md` lists `translateRegions` under Settings with its default (all four off), and Settings access notes it is pushed live but takes effect at the next page run, like site rules.

**Source:** `specs/2026-11-08/08-translate-main-content-only.md` (User Stories 9–11; Implementation Decisions: Settings, Validation, Options page, Docs (Settings parts); Testing Decisions: Settings, Messaging, Settings and options). Brief: `briefs/2026-11-08/04-translate-main-content-only.md` (Acceptance 4, part of 9).

**Blocked by:** None (can start immediately).

- [x] `DEFAULT_SETTINGS.translateRegions` is all four `false`; a stored partial `translateRegions` (for example only `{ navigation: true }`) reads back through `getSettings`, `watchSettings`, and `toPageSettings` as all four booleans.
- [x] Two back-to-back `saveTranslateRegion` calls for different regions both persist.
- [x] `isPageSettings` rejects a reply whose `translateRegions` is missing or has a non-boolean field (added to the invalid-reply cases); the full-settings push test includes `translateRegions`.
- [x] The options page shows the heading "Translate these page regions too", four checkboxes labelled Header, Footer, Navigation, Sidebar, all unchecked by default, and the hint text.
- [x] Checking a box saves `translateRegions` at once; after remounting the options page the saved values show.
- [x] `docs/behavior.md` lists `translateRegions` under Settings with its default, and Settings access says it takes effect at the next page run.

**Validation results:** `pnpm install`, `pnpm compile`, `pnpm test` (299 tests), `pnpm check:zip`, and the behavior-doc grep all passed. TDD seams: settings storage/page projection, runtime settings messages, and the mounted options page, as specified in the Spec.

**Validation:**
- `pnpm install` — the worktree has no `node_modules` yet.
- `pnpm compile` — type check passes.
- `pnpm test` — new settings, settings-values, messaging, and options tests for each criterion above pass, plus all existing tests.
- `grep -q 'translateRegions' docs/behavior.md` — behavior doc records the setting.
- `pnpm check:zip` — the extension still builds and zips.
