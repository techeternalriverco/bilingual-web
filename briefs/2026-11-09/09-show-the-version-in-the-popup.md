# Show the version in the popup

## Goal

Opening the extension's popup shows the version of the build Chrome has loaded, for example `v0.2.0`, in every popup state. Lester can tell at a glance whether Chrome is running the build he just installed.

## Why

Lester installs new builds with "Load unpacked" and tests them on real pages. Until now every build reported `0.1.0`, so when a page misbehaved he could not tell whether he was looking at the new build, an old one that was never reloaded, or a second copy of the extension. A wrong guess sends him chasing a bug that is already fixed, as happened while checking the X translation. The version now goes up with every delivered Brief, so showing it in the popup turns "which build is this?" into a glance.

## Scope

- The popup shows the extension's version, prefixed with `v`, as quiet secondary text that does not compete with the translate action.
- It is the same version `chrome://extensions` shows for the extension, which comes from the project's version file (`package.json`), so the two never disagree.
- It shows in every popup state: API key not set, page available, and "Not available on this page".
- `docs/behavior.md` records where the version is shown and where it comes from.

## Out of scope

- Showing the version on the options page, in pages the extension translates, or anywhere else.
- A changelog view, "what's new" notice, or update prompt.
- A build number, commit hash, or build date next to the version.
- Changing how or when the version is bumped (the release step of the delivery flow handles that).

## Acceptance

1. The popup shows `v` followed by the extension's manifest version, and that value equals the `version` in `package.json` of the build (shown by a test that renders the popup with a given manifest version).
2. The version shows in each popup state: no API key, a translatable page, and "Not available on this page".
3. The version text is visually secondary to the translate button and the status text, and the popup layout is otherwise unchanged.
4. `docs/behavior.md` states that the popup shows the version and that it comes from `package.json` through the manifest.
5. `pnpm compile` and `pnpm test` pass.
6. After loading the built extension in Chrome, the popup's version matches the version on its card at `chrome://extensions`. (manual)
