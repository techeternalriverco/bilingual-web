Status: completed
# 02: Pages save the button position through the background

**What to build:** A content script can ask the background to store a new floating button position, and every open tab then receives it through the existing settings push. The background accepts only this one field from pages, validates and clamps it, and never changes any other setting.

Follow the Spec's Implementation Decisions exactly:

- **Message**: `{ type: 'saveFloatingButtonTop', top: number }`, sent by a content-side helper in `utils/messaging.ts`.
- **Background listener**: a new listener in `utils/messaging.ts` that receives `saveSettings` as an injected dep (like `listenForPageSettings({ getSettings, watchSettings })`), so `messaging.ts` never imports `utils/settings.ts` at runtime and `utils/content-imports.test.ts` stays green. Wired in `entrypoints/background.ts`. It ignores a `top` that is not a finite number, clamps a finite one to `[0, 1]`, and calls `saveSettings({ floatingButtonTop })` with only that field.
- **Docs**: `docs/behavior.md` Settings access notes the one page-originated write: pages write `floatingButtonTop` only through the background's `saveFloatingButtonTop` message.

**Source:** `specs/2026-11-09/17-drag-the-floating-button.md` (User Stories 5–7, 10, 11; Implementation Decisions: Writing from a page, Docs; Testing Decisions: Background). Brief: `briefs/2026-11-09/10-floating-translate-button.md` (Acceptance 6).

**Blocked by:** 01: The floating button sits at the stored vertical position.

- [x] The content-side helper sends `{ type: 'saveFloatingButtonTop', top }`.
- [x] The background listener saves a valid value as `{ floatingButtonTop: top }` and nothing else.
- [x] It clamps an out-of-range finite value (e.g. `-0.3` → `0`, `1.7` → `1`).
- [x] It ignores a non-number, `NaN`, or `Infinity` and calls `saveSettings` not at all.
- [x] It ignores other message types.
- [x] `utils/content-imports.test.ts` stays green; the background wires the listener.
- [x] `docs/behavior.md` Settings access describes the page-originated write.

**Validation:**
- `pnpm compile` — type check passes.
- `pnpm test utils/messaging.test.ts utils/background.test.ts utils/content-imports.test.ts` — listener, helper, wiring, and import-boundary tests pass.
- `pnpm test` — the full suite passes.
- `pnpm check:zip` — the bundle builds and packages.

**Validation results:**
- TDD seam: runtime messages and background startup, as agreed in the Spec. Observed red-to-green for the save request, clamping, invalid-value rejection, and startup wiring.
- `pnpm compile`: passed.
- Targeted messaging/background/import-boundary checks: 74 tests passed.
- `pnpm test`: 476 tests passed across 22 files.
- `pnpm check:zip`: passed; valid Manifest V3 package.
