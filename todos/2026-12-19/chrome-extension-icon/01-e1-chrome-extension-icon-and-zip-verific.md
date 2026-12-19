Status: in_progress
# 01: E1 Chrome extension icon and zip verification

**What to build:** Package and declare the four approved E1 dual-tile transparent RGBA PNG extension icons (`16×16`, `32×32`, `48×48`, and `128×128`) unchanged in the Chrome Manifest V3 build and distributable zip archive so Chrome displays the branded icon in the toolbar and `chrome://extensions` instead of its default gray `"b"` placeholder, and extend Chrome zip packaging verification (and its test suite) to assert the `16`, `32`, `48`, and `128` manifest icon declarations, archive presence, exact pixel dimensions, and transparent RGBA PNG format while keeping all existing permissions, host permissions, content script registrations, and Lucide ISC license checks intact.

**Source:** `specs/2026-12-19/chrome-extension-icon.md`

**Covers:** #1, #2

**Blocked by:** None (can start immediately)

- [x] The four approved E1 transparent RGBA PNG assets from issue #11 are committed byte-for-byte unchanged, matching the exact pixel dimensions, byte sizes, PNG 8-bit RGBA format (color type 6), and SHA-256 digests specified in `specs/2026-12-19/chrome-extension-icon.md`: `16×16` (958 bytes, `65404539c8129a4f10650b4b789efbd69271d140b1fc020f988083f3a7864532`), `32×32` (2078 bytes, `7a103190a33e050ba75dc36d1173886cfd19ab5cf6d200e9beb746bf78a9e162`), `48×48` (3603 bytes, `2b98437bc144bd23011f05b32f1371aec3eb695429dffc5286b98965175f1119`), and `128×128` (14622 bytes, `be85d39e8964484d2e7a0143f8d0a910c3b2527450c28661eb5d2c9bfcd49da8`).
- [x] The built Chrome Manifest V3 `manifest.json` declares `icons` for sizes `"16"`, `"32"`, `"48"`, and `"128"` (and if `action.default_icon` is declared separately, it declares `"16"`, `"32"`, `"48"`, and `"128"` referencing the same packaged PNG assets), and every declared icon path exists in `.output/*-chrome.zip` with the exact approved PNG bytes for that size.
- [x] Chrome zip packaging verification (`pnpm check:zip`) asserts that `manifest.icons` declares `"16"`, `"32"`, `"48"`, and `"128"`, rejects non-map or incomplete `manifest.action.default_icon` when present, verifies every declared icon path exists inside `.output/*-chrome.zip`, and checks that every referenced archive entry is a valid PNG with transparent RGBA color type 6 and exact IHDR dimensions matching its declared manifest size.
- [x] Automated tests for zip packaging verification prove that valid archives pass while missing icon size entries, missing icon archive files, non-PNG files, mismatched PNG dimensions, non-RGBA PNG color types, and invalid `action.default_icon` declarations fail, alongside existing permission, host-permission, YouTube content script, and Lucide license checks.
- [x] Existing `manifest_version` (`3`), `version` sync with `package.json`, `permissions` (`["storage", "scripting", "activeTab"]`), `host_permissions` (`["https://openrouter.ai/*"]`), unfiltered top-frame YouTube `MAIN` `document_start` registration, and Lucide `languages` ISC license notice remain unchanged.

**Validation:**
- `pnpm vitest run scripts/check-zip.test.mjs` — verifies zip packaging validation accepts valid icon declarations and RGBA PNGs and rejects missing/incomplete icon maps, missing archive files, non-PNGs, mismatched dimensions, non-RGBA PNGs, invalid `action.default_icon`, and existing manifest/content-script regressions.
- `pnpm check:zip` — builds the real `.output/*-chrome.zip` archive and confirms `manifest.json` declares all four icon sizes, every icon exists inside the zip with valid RGBA PNG headers and exact dimensions, and existing manifest and Lucide license invariants pass.
- `pnpm compile` — verifies TypeScript types across the codebase.
- `pnpm lint` — verifies Biome lint and formatting compliance.

**Validation results:**
- Passed `pnpm vitest run scripts/check-zip.test.mjs` (9 tests), `pnpm check:zip`, `pnpm compile`, and `pnpm lint`.
- WXT generated the four manifest entries from `public/icon/` with no action override. Compared source, unpacked output, and archived bytes for every size: identical, matching all specified byte counts and SHA-256 digests.
- Full verification is reserved for merge. Lester owns the post-merge Chrome visual check on issue #11.
