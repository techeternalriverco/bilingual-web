---
name: ship-brief
description: "Deliver one confirmed Brief end to end as the repo's Firstmate: cut it into Specs, ship each with ship-spec-auto, verify the Brief's Acceptance list, bump the version and CHANGELOG, push the ship branch, and keep its report note in the laboratory vault. Invoked by ship-queued-briefs with a Brief path."
disable-model-invocation: false
---

# Ship Brief

A **Brief** is a requirement Lester confirmed in the hub: Goal, Why, Scope, Out of scope, Acceptance, References. It says what and why, never how. You own the how: the Specs, every decision, the review, and the push. Lester hears from you through the Brief's `status` and its report note, and in this pane only when you are `blocked`.

The Brief is a note in the `laboratory` vault, given to you as an absolute path by `ship-queued-briefs`. Read it as a file; never edit it. Its status and its report note change only through `ship-queued-briefs`' scripts: `set-status.sh` and `report-note.sh`. Run from the repo's main checkout on the ship branch: `target=` in `SETTINGS.conf`.

## Report note

`reports/<project>/<Title>.md` in the vault, created when the Brief started. Its sections are Steps, Specs, Decisions, Acceptance, and Escalations; each section's `%% ... %%` comment says what goes there. It is your memory across turns: the pipeline prompts you between steps, your context may be compacted, and a new session may pick the run up. On every turn, read it first with `report-note.sh read` and continue from the first step it does not mark done.

Update it after every step, Spec state change, and decision: write the whole body to a file under `.pipeline/` and run `report-note.sh write <brief> <file>`. Replace each comment with content as its section fills in. Write Steps as a plain list, one line per step: number, name, and `done`, `in progress`, or `not started`, with a short note. In this vault only manual Acceptance checks are Markdown tasks, so never put `- [ ]` anywhere else. Record `Base: <sha>` as the first line under Steps.

## Deciding

You decide every question yourself, from Specs and the pipeline alike, except the two cases below. Pick the option that best serves the Brief's Goal and Why, stays inside Scope, and follows the repo's docs; then log it under Decisions with the Brief section or evidence it rests on.

**Escalate** only when:

1. **Stuck**: the same failure survives two attempts, or the way forward needs something the pipeline's hard rules forbid. Examples: a rebase conflict with work that is not yours, validation that keeps failing, a launch failure outside your own Specs, a rejected push.
2. **Outside the Brief**: the only way forward changes the Brief's Goal or an Acceptance criterion, does what Out of scope excludes, or needs credentials or an action outside the repo.

**Propose an end-to-end flow** when you believe the work needs a new end-to-end file the Brief's Scope does not name. It never stops the run: the Specs test the behaviour at the cheapest layer that observes it, and you add no end-to-end file. Send the proposal to Jensen, the hub agent, with the SendMessage tool, to the session named `ceo`: the project, the Brief's title, the flow from the first page to the end result, why no cheaper layer is enough, and which layer tests it now. If SendMessage cannot reach `ceo`, write the same under Decisions, starting the line with `Proposed e2e:`. Either way, log the proposal under Decisions.

To escalate: write the question and its options under Escalations, run `set-status.sh <brief> blocked`, write in this pane exactly what you need from Lester, and stop. Keep every worktree, branch, and tab. When Lester answers, add his decision and the time under Escalations, run `set-status.sh <brief> doing`, and continue from where you stopped.

## Steps

1. **Start.** Write `Base:` = `git rev-parse HEAD` into the report note, unless it already has one from an earlier session. Read the Brief, every hub doc its References name, the repo's `AGENTS.md`, and the code the Brief's Scope touches.

2. **Cut Specs.** Read `.agents/skills/to-spec/SKILL.md` and follow its Process, lint included, with the Brief as the settled conversation. Every Spec is estimated at 5 Tickets or fewer, split along user-facing outcomes, and ordered with its `Depends on` list. Fill the template's `Brief:` line with the Brief's absolute path. Questions to-spec would ask, including every **decide** lint finding, are yours to decide; log each decision under Decisions. An end-to-end proposal from the lint goes through [Propose an end-to-end flow](#deciding).

3. **Commit.** Check `git branch --show-current` is the ship branch and `git status --porcelain` lists nothing but your Specs. Commit each Spec on its own as `docs: add <title> spec`. Record the Specs and their order in the report note.

4. **Ship.** For each Spec in order, write its Tickets, then launch it:
   - **Tickets.** Read `.agents/skills/to-tickets/SKILL.md` and follow it for the Spec, here in the main checkout on the ship branch, just before you launch that Spec, so the Tickets describe the code as it is now. Questions to-tickets would ask are yours to decide; log each decision under Decisions. A Spec that needs more than 5 Tickets is a Spec to split: revise it and add the new Specs through step 2, commit them as in step 3, and record the new order. A Spec that is already `planned` with its Tickets committed, from an earlier session, needs no new Tickets.
   - **Launch.** Invoke the `ship-spec-auto` skill with the Skill tool on `<spec-path> <brief-path>`, then end your turn. Answer its `[ship-spec-auto <slug>]` prompts as that skill says. Launch the next Spec only after the current one reports `done`. Done when every Spec is `merged`.

5. **Verify.** Dispatch one fresh sub-agent with the repo path, the Brief path, `Base`, and the instructions in [acceptance-check.md](references/acceptance-check.md). Record every verdict under Acceptance, numbered as in the Brief: `pass` or `fail` with its evidence, and every `manual` criterion as a task, `- [ ] (manual) <number>: what Lester should check on the preview, and where`.
   - Any `fail` or Out of scope finding: start a gap round. Cut Specs that close exactly those gaps through step 2, then repeat steps 3 to 5 for them, marked `gap round N`. At most two gap rounds.
   - Done when no criterion is `fail`, or after the second gap round.

6. **Release.** Read `.agents/skills/bump-version/SKILL.md` and follow it with `Base` as the start, the Brief's title (its file name without `.md`), and every acceptance criterion still `fail` as left out. Every delivered Brief, `done` or `partial`, is one release. Log each bump and its reason, or the "No version bump" line, under Decisions, and run `report-note.sh set <brief> version "<component> X.Y.Z, ..."`, or `"none"`.

7. **Report.** Bring the report note up to date: every step, Spec, decision, Acceptance verdict, and escalation. Nothing is committed for it; the report lives only in the vault.

8. **Push.** `git push origin <ship branch>`. Push only this branch, never with force. A rejected push is a stuck run: escalate.

9. **Close.** Mark the last steps done in the report note, then run `set-status.sh <brief> <done|partial> <pushed-sha>`: `done` when no criterion is `fail`, otherwise `partial`. Return to `ship-queued-briefs`.
