# Changelog

Each component keeps a `CHANGELOG.md` beside its version file. It is written for the people who use the component, not for developers: someone installing the new version reads it to learn what changed for them. A release that changes nothing they can see still gets an entry, with one line that says so. This follows Keep a Changelog 1.1.0, trimmed to what these repos use.

## Template for a new file

`add-release.sh` creates a missing changelog from this:

```markdown
# Changelog

All notable changes to this component, newest first. One release per delivered change; versions are MAJOR.MINOR.PATCH, and each entry says what users can see.
```

## One release

```markdown
## [1.5.0] - 2026-11-09

### Added

- The popup shows the version of the loaded build.

### Fixed

- Names and handles on X are no longer translated.

Brief: Show the Version in the Popup
```

`add-release.sh` writes the heading, places the release, and adds the closing line. You write only the groups and their lines.

- Heading: `## [X.Y.Z] - YYYY-MM-DD`, today's date in ISO 8601.
- The newest release goes first, directly under the file's intro. Never edit or reorder older releases.
- Group the lines under these headings, in this order, and leave out empty groups:
  - `Added`: new features.
  - `Changed`: changes to existing behaviour.
  - `Deprecated`: features that still work but will be removed.
  - `Removed`: features taken out.
  - `Fixed`: bug fixes.
  - `Security`: fixes for vulnerabilities.
- The release ends with the `Brief:` or `Commits:` line from the skill's Changelog step.
- No `Unreleased` section and no comparison links: each change is released when it is delivered, and releases are not tagged.

## Writing the lines

- One line per change the user can notice, in plain English, starting with what they see: "The popup shows the version", not "Add version span to Popup.tsx".
- Name the feature or screen the way the user knows it. No file names, function names, ticket numbers, or commit hashes.
- Merge related commits into one line. Leave out tests, refactors, and tooling unless they are the only change. When they are, write one line under `Changed` saying what the user gets from it, or that nothing visible changed: "Faster startup", or "No visible change; internal cleanup".
- Write only what was delivered. Anything the caller listed as left out, or any acceptance criterion that failed, stays out.
- A breaking or surprising change says what the user has to do: "Settings are reset; set your API key again."

Bad: "Refactor collector; fix tests; update deps (#42)". Good: "Pages with infinite scroll keep translating new posts."
