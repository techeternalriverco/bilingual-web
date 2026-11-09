---
name: ship-brief
description: "Deliver one confirmed Brief end to end as the repo's Firstmate: cut it into Specs, ship each with ship-spec-auto, verify the Brief's Acceptance list, bump the version and CHANGELOG, push the ship branch, and report. Invoked by ship-queued-briefs with a Brief path."
disable-model-invocation: false
---

# Ship Brief

A **Brief** is a requirement the user confirmed in the hub: Goal, Why, Scope, Out of scope, Acceptance, References. It says what and why, never how. You own the how: the Specs, every decision, the review, and the push. The user hears from you three times at most: `done`, `partial`, or `blocked`.

Run from the repo's main checkout on the ship branch: `target=` in `.agents/ship-spec.conf`. Queue states go through `ship-queued-briefs`' `record.sh`.

## Progress file

`.pipeline/<brief-slug>.progress.md`, where `<brief-slug>` is the Brief's file name without `.md`. It follows [report-template.md](references/report-template.md) and is your memory across turns: the pipeline prompts you between steps, and your context may be compacted. Update it after every step, Spec state change, and decision. On every turn, read it first and continue from the first step it does not mark done. `.pipeline/` is ignored by git, so the main checkout stays clean for merges.

## Deciding

You decide every question yourself, from Specs and the pipeline alike, except the two cases below. Pick the option that best serves the Brief's Goal and Why, stays inside Scope, and follows the repo's docs; then log it under Decisions in the progress file with the Brief section or evidence it rests on.

**Escalate** only when:

1. **Stuck**: the same failure survives two attempts, or the way forward needs something the pipeline's hard rules forbid. Examples: a rebase conflict with work that is not yours, validation that keeps failing, a launch failure outside your own Specs, a rejected push.
2. **Outside the Brief**: the only way forward changes the Brief's Goal or an Acceptance criterion, does what Out of scope excludes, or needs credentials or an action outside the repo.

To escalate: record `blocked` with a one-line reason, log it under Escalations, write in this pane exactly what you need from the user, and stop. Keep every worktree, branch, and tab. When the user answers, record `started` and continue from where you stopped.

## Steps

1. **Start.** Create the progress file with the Brief path and `Base:` = `git rev-parse HEAD`. Read the Brief, every hub doc its References name, the repo's `AGENTS.md`, and the code the Brief's Scope touches.

2. **Cut Specs.** Read `.agents/skills/to-spec/SKILL.md` and follow its Process, with the Brief as the settled conversation. Every Spec is estimated at 5 Tickets or fewer, split along user-facing outcomes, and ordered with its `Depends on` list. Put the line `` Brief: `<brief path>` `` right after the title, before `Depends on`. Questions to-spec would ask are yours to decide.

3. **Lint.** Dispatch one fresh sub-agent with the repo path, the Brief path, the Spec paths, the hub docs the Brief references, and the instructions in [spec-lint.md](references/spec-lint.md). Apply every **fix** finding, decide every **decide** finding, and log the decisions. Done when the sub-agent returns "No findings" or every finding is applied or decided.

4. **Commit.** Check `git branch --show-current` is the ship branch and `git status --porcelain` lists nothing but your Specs. Commit each Spec on its own as `docs: add <title> spec`. Record the Specs and their order in the progress file.

5. **Ship.** For each Spec in order, invoke the `ship-spec-auto` skill with the Skill tool on `<spec-path> <brief-path>`, then end your turn. Answer its `[ship-spec-auto <slug>]` prompts as that skill says. Launch the next Spec only after the current one reports `done`. Done when every Spec is `merged`.

6. **Verify.** Dispatch one fresh sub-agent with the repo path, the Brief path, `Base`, and the instructions in [acceptance-check.md](references/acceptance-check.md). Record every verdict under Acceptance.
   - Any `fail` or Out of scope finding: start a gap round. Write Specs that close exactly those gaps, then repeat steps 3 to 6 for them, marked `gap round N`. At most two gap rounds.
   - Done when no criterion is `fail`, or after the second gap round.

7. **Release.** Every delivered Brief, `done` or `partial`, is one release.
   - Read `version_file=` from `.agents/ship-spec.conf`: the one file that holds the project's version. If it is absent, skip this step and log "No version bump: `version_file` is not set" under Decisions.
   - Pick the bump and log it with its reason: **minor** when the Brief adds or changes behaviour the user can see, **patch** when it only fixes behaviour, **major** only when the Brief says so.
   - Write the new version: the `version` field when the file is a `package.json`, otherwise the file's whole content, one `X.Y.Z` line.
   - Add the release at the top of `CHANGELOG.md` at the repo root, in [Keep a Changelog](https://keepachangelog.com/en/1.1.0/) form: `## [X.Y.Z] - YYYY-MM-DD`, then `Added`, `Changed`, `Fixed`, or `Removed` groups as needed. Write one plain line per change the user can see, in English, only for what this Brief actually delivered; leave out anything a `fail` criterion shows missing. End the release with `` Brief: `<brief path>` ``. Create the file with a `# Changelog` heading if it does not exist.
   - Commit both files as `chore(release): X.Y.Z`, and record `Version: X.Y.Z` in the progress file.

8. **Report.** Copy the progress file to `<brief path without .md>.report.md` beside the Brief, fill in Outcome (`done` when no criterion is `fail`, otherwise `partial`), and commit it as `docs: add <title> brief report`.

9. **Push.** `git push origin <ship branch>`. Push only this branch, never with force. A rejected push is a stuck run: escalate.

10. **Close.** Record the outcome with `record.sh <brief> <done|partial> <pushed-sha> "<passed>/<total> acceptance passed; <manual count> manual; version <X.Y.Z or none>; report <report path>"`. Return to `ship-queued-briefs`.
