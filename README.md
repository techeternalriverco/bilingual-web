# bilingual-web

A Chrome extension that translates the page you are reading into Traditional Chinese (zh-TW) by default, using your own OpenRouter API key.

## Requirements

- Node.js for development tools (tested with 26.15.1; `jsdom` requires `^22.22.2 || ^24.15.0 || >=26.0.0`)
- [Bun](https://bun.sh/) for package management and running scripts (tested with 1.5.0)
- Chrome or another Chromium-based browser

## Build

In a fresh clone or worktree, install the locked dependencies and build the zip:

```sh
bun install --frozen-lockfile
bun run zip
```

Use `bun install` without `--frozen-lockfile` when intentionally updating dependencies and `bun.lock`.

- `bun run zip` builds the extension and writes the distributable zip to `.output/bilingual-web-<version>-chrome.zip`.
- `bun run build` builds the unpacked extension into `.output/chrome-mv3/` without zipping it.

## Install in Chrome ("Load unpacked")

1. Unzip `.output/bilingual-web-<version>-chrome.zip` into a folder you keep (Chrome loads it from there). If you ran `bun run build`, use `.output/chrome-mv3/` directly.
2. Open `chrome://extensions`.
3. Turn on **Developer mode** (top right).
4. Click **Load unpacked** and select the unzipped folder (the one that contains `manifest.json`).
5. Open the extension's popup and click **Settings** to enter your OpenRouter API key.

## Develop

- `bun run dev` runs the extension with hot reload.
- `bun run lint` checks lint and formatting across the repository.
- `bun run lint:fix` formats files and applies safe lint fixes.
- `bun run compile` type-checks the project.
- `bun run test` runs the Vitest suite. Do not use `bun test`, which runs Bun's built-in test runner instead.
- `bun run check:zip` builds the zip and checks that it holds a valid Manifest V3 `manifest.json`.

Run `bun run verify` before merging. It runs lint, typechecking, tests, and the extension zip check.

To enable the check-only pre-commit hook in a local clone, run `git config --local core.hooksPath .githooks`. The hook checks staged code without changing the working tree. If it reports lint or formatting issues, run `bun run lint:fix` and re-stage the fixes. See [linting scope](docs/linting.md) for configuration exceptions.

Product rules (settings, defaults) live in [`docs/behavior.md`](docs/behavior.md).
