# Versioning

Versions are `MAJOR.MINOR.PATCH`, three non-negative integers with no leading zeros, such as `1.4.2`. This is Semantic Versioning 2.0.0, trimmed to what these repos use.

## Which number goes up

- **MAJOR**: only when the Brief, or the user, says this release is a major one. Never on your own judgment, even for a large change.
- **MINOR**: the release adds something the user can see or use, or changes how something they can see behaves: a new feature, a new setting, a changed default, a redesigned screen, a removed feature.
- **PATCH**: the smallest release. The release only fixes behaviour that did not work as intended, or changes only what the user cannot see (tests, refactors, build or tooling), without adding or changing anything else the user can see. A fix you found and made on your own, with nobody asking for it, is a PATCH too.

When a release both adds and fixes, it is a MINOR release. When unsure between MINOR and PATCH, ask "after this release, does the user have a new way to use it or a different result from the same action they took before?" Yes is MINOR.

## How it goes up

- Raising MAJOR sets MINOR and PATCH to 0 (`1.4.2` to `2.0.0`). Raising MINOR sets PATCH to 0 (`1.4.2` to `1.5.0`). Raising PATCH changes only PATCH (`1.4.2` to `1.4.3`).
- One release raises one number by one.
- Versions only go up. Never reuse or lower a released version, even after a revert: release the revert as a new version.
- No pre-release or build suffixes (`-beta`, `+build.5`).

## 0.x versions

A component below `1.0.0` is still taking shape. The same rules apply: MINOR for features and behaviour changes, PATCH for fixes. Moving to `1.0.0` is a MAJOR release, so it happens only when the user says so.

## What is not a release

Changes only to `briefs/`, `specs/`, `todos/`, `backlog/`, or `docs/` folders, and changes outside every component, do not release anything: `changed-components.sh` leaves them out. Everything else inside a component counts, whether or not the user can see it. Tests, refactors, and build or tooling changes release a PATCH when nothing else changed.
