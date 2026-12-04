---
name: bump-version
description: "Release the components a finished change touched: bump each one's version and add a CHANGELOG entry, then commit. Use after you finish and commit a task or deliver a Brief that changed a component, or when the user runs /bump-version. Not in the middle of a larger delivery: a delivery is released once, at its end."
disable-model-invocation: false
---

# Bump Version

One finished change is one release of each component it touched. A **component** is a directory with its own version file, listed in the repo's `SETTINGS.conf`.

## When

- The user runs `/bump-version`.
- You finished a task and committed it: release once for all of the task's commits, not once per commit.
- You delivered a Brief: release once for the whole Brief, with the commit it started from and its title.
- Never in the middle of a larger delivery. When your work is one step of it (a Ticket, a review, one Spec of a Brief), do not release: whoever runs the delivery releases it once, at its end.

## Inputs

- **Start** (required): the commit the change started from. Everything in `<start>..HEAD` is this release. When you finished a task yourself, it is the commit before the task's first commit. When the user did not give one, ask.
- **Brief title** (optional): the title of the Brief the change delivered, its note's file name without `.md`.
- **Left out** (optional): parts the caller says were not delivered, such as failed acceptance criteria. Never write them into the changelog.

## Rules

Read [versioning.md](references/versioning.md) and [changelog.md](references/changelog.md) before the first release in a session. They are the whole standard; do not look anything up elsewhere.

## Steps

1. **Changed components.** Run `bash scripts/changed-components.sh <start>` in this skill's folder, from inside the repo. It reads every `version_file=` line in `SETTINGS.conf`: each names a version file, a `package.json` (its `version` field) or a plain file holding one `X.Y.Z` line. The component is the file's directory (`.` for the repo root), and its changelog is `CHANGELOG.md` beside the file. A component changed when `<start>..HEAD` lists a file in its directory outside any `briefs/`, `specs/`, `todos/`, `backlog/`, or `docs/` folder; a file inside a nested component counts only for the nested one.
   - It prints one line per changed component: the version file and its current version.
   - When it prints a `No version bump: ...` line instead, stop and report that line.
2. **Bump.** For each changed component, pick major, minor, or patch by [versioning.md](references/versioning.md), and note the reason in one line.
3. **Write.** For each changed component, run `bash scripts/set-version.sh <version-file> <major|minor|patch>`. It prints the old and new version, then every file it wrote. For a `package.json` it also sets the version in the `package-lock.json` beside it, so the two stay in step. Never edit a version by hand.
4. **Changelog.** For each changed component, write the release's groups and lines to a temporary file by [changelog.md](references/changelog.md): only the `### Added`-style headings and their lines, with no release heading and no closing line. Then run `bash scripts/add-release.sh <version-file> <entry-file> --brief "<brief title>"`, or `--commits <start short sha>..<HEAD short sha>` when there is no Brief. It adds the release above every older one in the `CHANGELOG.md` beside the version file, with the new version, today's date, and the closing line, and creates the changelog when it is missing. Never edit a changelog by hand.
5. **Commit.** Run `bash scripts/commit-release.sh <version-file>...` with every changed component's version file. It commits only the version files, their lock files, and their changelogs, as `chore(release): <component> X.Y.Z[, <component> X.Y.Z]`, and prints the commit hash. Do not push.
6. **Report.** Return each component's old and new version with its reason, or the "No version bump" line, and the commit sha.
