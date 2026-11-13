---
name: bump-version
description: "Release the components a finished change touched: bump each one's version and add a CHANGELOG entry, then commit. Use after you finish and commit a task that changed a component, or when the user runs /bump-version. Not on your own inside a ship-brief or ship-spec-auto run: ship-brief calls it once at the end."
disable-model-invocation: false
---

# Bump Version

One finished change is one release of each component it touched. A **component** is a directory with its own version file, listed in the repo's `.agents/ship-spec.conf`.

## When

- The user runs `/bump-version`.
- You finished a task and committed it: release once for all of the task's commits, not once per commit.
- `ship-brief` reads this skill at its Release step and passes its `Base` and the Brief's title.
- Never on your own while you work for `ship-brief` or `ship-spec-auto` (a Ticket, a review, a Spec run): the Brief is released once, at its end.

## Inputs

- **Start** (required): the commit the change started from. Everything in `<start>..HEAD` is this release. When you finished a task yourself, it is the commit before the task's first commit. When the user did not give one, ask.
- **Brief title** (optional): the title of the Brief the change delivered, its note's file name without `.md`.
- **Left out** (optional): parts the caller says were not delivered, such as failed acceptance criteria. Never write them into the changelog.

## Rules

Read [versioning.md](references/versioning.md) and [changelog.md](references/changelog.md) before the first release in a session. They are the whole standard; do not look anything up elsewhere.

## Steps

1. **Components.** Read every `version_file=` line in `.agents/ship-spec.conf`. Each names a version file: a `package.json` (its `version` field) or a plain file holding one `X.Y.Z` line. The component is the file's directory (`.` for the repo root), and its changelog is `CHANGELOG.md` beside the file. With no `version_file=` line, stop and report "No version bump: `version_file` is not set".
2. **Changed.** A component changed when `git diff --name-only <start>..HEAD` lists a file in its directory outside any `briefs/`, `specs/`, `backlog/`, or `docs/` folder. A file inside a nested component's directory counts only for the nested one. With no changed component, stop and report "No version bump: no component changed".
3. **Bump.** For each changed component, pick major, minor, or patch by [versioning.md](references/versioning.md), and note the reason in one line.
4. **Write.** Set each new version in its version file, changing nothing else in the file.
5. **Changelog.** Add each release at the top of its component's `CHANGELOG.md`, below the heading, by [changelog.md](references/changelog.md). End the release with `` Brief: <brief title> ``, or with `` Commits: `<start short sha>..<HEAD short sha>` `` when there is no Brief. Create the file from the template in [changelog.md](references/changelog.md) if it is missing.
6. **Commit.** Stage only the version files and changelogs you changed, and commit them as `chore(release): <component> X.Y.Z[, <component> X.Y.Z]`. Do not push.
7. **Report.** Return each component's old and new version with its reason, or the "No version bump" line, and the commit sha.
