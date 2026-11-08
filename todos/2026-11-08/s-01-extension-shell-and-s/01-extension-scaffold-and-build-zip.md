Status: ready_for_agent
# 01: Extension scaffold and build zip

**What to build:** A friend can clone the repo, run one documented command, and get a zip that loads in Chrome via "Load unpacked" without manifest errors. The loaded extension has a React popup that shows a "Settings" link opening the options page, a React options page shell, and a content script entrypoint that adds no UI framework to host pages. The test stack (Vitest, jsdom, React Testing Library, WXT's fake browser via `wxt/testing`) is set up so later Tickets can write tests immediately.

**Source:** `specs/2026-11-08/01-extension-shell-and-settings.md` (User Stories 1, 2, 15; Implementation Decisions: Toolchain, Build, Permissions, UI copy, Repo hygiene; Testing Decisions: Build, Prior art). Brief: `briefs/2026-11-07/01-bilingual-web-v1.md`.

**Blocked by:** None (can start immediately).

- [ ] WXT + TypeScript project managed with pnpm; React is used only by the popup and options entrypoints; the content script entrypoint exists and imports no UI framework.
- [ ] Manifest V3 with permission `storage` and host permission `https://openrouter.ai/*`.
- [ ] `pnpm build` produces the unpacked directory and `pnpm zip` produces the distributable zip; the zip's `manifest.json` has `manifest_version: 3`.
- [ ] A single messages module holds all extension UI text (English); this Ticket adds the options link text "Settings".
- [ ] The popup always renders a "Settings" link that opens the options page (React Testing Library test).
- [ ] `.gitignore` ignores `.output/` and `.wxt/`.
- [ ] README documents `pnpm build`, `pnpm zip`, and the Chrome "Load unpacked" steps.
- [ ] `pnpm test` runs Vitest with jsdom and React Testing Library available.

**Validation:**
- `pnpm install --frozen-lockfile` — lockfile committed and consistent.
- `pnpm compile` — TypeScript type check (`tsc --noEmit`) passes.
- `pnpm test` — popup "Settings" link test passes.
- `pnpm build` — unpacked build succeeds.
- `pnpm zip && unzip -p .output/*-chrome.zip manifest.json | jq -e '.manifest_version == 3 and (.permissions | index("storage")) and (.host_permissions | index("https://openrouter.ai/*"))'` — zip contains a valid MV3 manifest with the required permissions.
- `git check-ignore .output .wxt` — both build-output directories are ignored.
- Manual (after merge, recorded as untested if not run): load the unzipped build in Chrome via "Load unpacked" and confirm no manifest errors.
