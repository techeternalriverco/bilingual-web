# bilingual-web

A Chrome extension that translates the page you are reading into Traditional Chinese (zh-TW) by default, using your own OpenRouter API key.

## Requirements

- Node.js and [pnpm](https://pnpm.io/)
- Chrome or another Chromium-based browser

## Build

```sh
pnpm install
pnpm zip
```

- `pnpm zip` builds the extension and writes the distributable zip to `.output/bilingual-web-<version>-chrome.zip`.
- `pnpm build` builds the unpacked extension into `.output/chrome-mv3/` without zipping it.

## Install in Chrome ("Load unpacked")

1. Unzip `.output/bilingual-web-<version>-chrome.zip` into a folder you keep (Chrome loads it from there). If you ran `pnpm build`, use `.output/chrome-mv3/` directly.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder (the one that contains `manifest.json`).
5. Open the extension's popup and click **Settings** to enter your OpenRouter API key.

## Develop

- `pnpm dev` runs the extension with hot reload.
- `pnpm lint` checks lint and formatting across the repository.
- `pnpm lint:fix` formats files and applies safe lint fixes.
- `pnpm compile` type-checks the project.
- `pnpm test` runs the Vitest suite.
- `pnpm check:zip` builds the zip and checks that it holds a valid Manifest V3 `manifest.json`.

Run `pnpm verify` before merging. It runs lint, typechecking, tests, and the extension zip check.

To enable the check-only pre-commit hook in a local clone, run `git config --local core.hooksPath .githooks`. The hook checks staged code without changing the working tree. If it reports lint or formatting issues, run `pnpm lint:fix` and re-stage the fixes. See [linting scope](docs/linting.md) for configuration exceptions.

Product rules (settings, defaults) live in [`docs/behavior.md`](docs/behavior.md).
