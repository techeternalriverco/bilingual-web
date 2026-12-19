Status: ready_for_planning
# Chrome extension icon

Issue: `https://github.com/techeternalriverco/bilingual-web/issues/11`

## Problem Statement

Currently `bilingual-web` declares no extension icons in its Chrome Manifest V3 output or packaged assets. As a result, Chrome falls back to a generic gray square with a lowercase `"b"` placeholder in both the browser toolbar and `chrome://extensions`, which lacks visual identity and breaks consistency with the extension's dual-tile brand motif.

## Solution

Package and declare the four approved E1 dual-tile extension icons—a deep charcoal (`#18181B`) squircle framing warm-white (`"A"`) and amber-gold (`"文"`) tiles on a transparent canvas—at `16×16`, `32×32`, `48×48`, and `128×128` pixels in the Chrome Manifest V3 build and `.output/*-chrome.zip` archive, and extend automated packaging verification to validate the icon manifest declarations and packaged PNG assets without altering permissions, content script registrations, or license notices.

## User Stories

1. As a Chrome user, I want `bilingual-web` to package and declare the approved E1 dual-tile extension icon at `16`, `32`, `48`, and `128` pixels in its Chrome Manifest V3 build, so that the Chrome toolbar and `chrome://extensions` display the crisp branded icon instead of Chrome's default gray `"b"` placeholder.
2. As a maintainer, I want automated packaging verification to fail if `manifest.json` omits any of the `16`, `32`, `48`, or `128` icon declarations or if any declared icon path is missing from `.output/*-chrome.zip` or fails PNG dimension/RGBA validation, while continuing to enforce existing permissions, host permissions, YouTube content script registration, and Lucide ISC license notice invariants, so that packaging regressions are caught before release.

## Implementation Decisions

- **Approved E1 PNG assets (unchanged).**
  - Commit the four approved transparent RGBA PNG assets from issue #11 byte-for-byte unchanged—do not redraw, resize, re-encode, or recompress them:
    - `16×16`: 958 bytes, 8-bit RGBA PNG (color type 6), SHA-256 `65404539c8129a4f10650b4b789efbd69271d140b1fc020f988083f3a7864532`
    - `32×32`: 2078 bytes, 8-bit RGBA PNG (color type 6), SHA-256 `7a103190a33e050ba75dc36d1173886cfd19ab5cf6d200e9beb746bf78a9e162`
    - `48×48`: 3603 bytes, 8-bit RGBA PNG (color type 6), SHA-256 `2b98437bc144bd23011f05b32f1371aec3eb695429dffc5286b98965175f1119`
    - `128×128`: 14622 bytes, 8-bit RGBA PNG (color type 6), SHA-256 `be85d39e8964484d2e7a0143f8d0a910c3b2527450c28661eb5d2c9bfcd49da8`
  - Verify each committed PNG file locally against these byte sizes and SHA-256 digests so no asset is altered.

- **Chrome Manifest V3 icon declaration and packaging.**
  - Wire the four PNG assets into the Chrome Manifest V3 build so the built `manifest.json` declares `icons` entries for sizes `"16"`, `"32"`, `"48"`, and `"128"`.
  - For the toolbar action icon, either let Chrome inherit `icons` by keeping `action.default_icon` unset, or declare `action.default_icon` as a size map with `"16"`, `"32"`, `"48"`, and `"128"` pointing to the same packaged PNG paths.
  - Every icon path declared in `manifest.json` must be packaged into `.output/*-chrome.zip` (and the unpacked Chrome MV3 build output) with the exact approved PNG bytes for that size.

- **Packaging verification contract.**
  - Extend the repository's Chrome zip packaging verification (`pnpm check:zip`, executed by `pnpm verify`) to assert:
    - `manifest.icons` is a map declaring entries for `"16"`, `"32"`, `"48"`, and `"128"`.
    - When `manifest.action.default_icon` is present, it is a map declaring entries for `"16"`, `"32"`, `"48"`, and `"128"` (a bare string or partial size set is rejected).
    - Every icon path referenced by `manifest.icons` (and `manifest.action.default_icon`, when present) exists inside `.output/*-chrome.zip`.
    - Each referenced archive file is a valid PNG whose header declares exact width and height matching its manifest size (`16×16`, `32×32`, `48×48`, or `128×128`) and transparent RGBA format (color type 6).

- **Preserved manifest, license, and product invariants.**
  - Keep `manifest_version` at `3` and `version` synchronized with `package.json`.
  - Keep `permissions` strictly `["storage", "scripting", "activeTab"]` and `host_permissions` strictly `["https://openrouter.ai/*"]`.
  - Keep the single unfiltered top-frame YouTube `MAIN` `document_start` content script registration (`https://www.youtube.com/*`) unchanged.
  - Keep the Lucide `languages` ISC license notice in the built webpage content script unchanged.
  - Leave existing product behavior documentation unchanged unless a documented rule conflicts with declaring extension icons (none currently does).

## Testing Decisions

- Test external, observable packaging verification behavior rather than internal helper structure:
  - Verify that a Chrome MV3 archive with valid `16`, `32`, `48`, and `128` icon declarations and matching transparent RGBA PNG entries passes packaging verification, while missing size entries, missing archive files, non-PNG files, mismatched PNG dimensions, non-RGBA PNG color types, or invalid `action.default_icon` declarations fail verification.
  - Confirm existing packaging checks (permissions, host permissions, YouTube `MAIN` `document_start` content script registration, and Lucide ISC license notice) remain enforced and `pnpm verify` exits with code 0.
- Prior art: existing zip packaging validation test suite in the repository.
- No new end-to-end tests are planned (none were requested in the issue).
- Manual checks after merge:
  - **Owner:** Lester.
  - **Prerequisites:** Build and load the unpacked extension in Chrome.
  - **Check & expected evidence:** Check `bilingual-web` in `chrome://extensions` (white card) and pinned in Chrome's light and dark toolbars, confirming the E1 icon renders crisply with transparent corners and no white halo or default gray `"b"` fallback, and record the pass/fail result on issue #11.

## Out of Scope

- Any changes to the YouTube player bilingual subtitle button (`v0.16.0` borderless V3 SVG), the right-edge webpage floating translate button (Lucide `languages` icon), popup UI, or options page UI.
- Dynamic toolbar badges or state-dependent icon swapping.
