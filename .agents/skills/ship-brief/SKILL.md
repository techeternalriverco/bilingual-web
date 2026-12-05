---
name: ship-brief
description: "Deliver this project's released Briefs from the laboratory vault one at a time, oldest first: cut each into Specs, ship them with ship-spec, verify the Brief's Acceptance list, bump the version and CHANGELOG, push the ship branch, and keep its report note. Invoke as `/ship-brief` from the main checkout, as often as you like: it picks the run up where it stands."
disable-model-invocation: false
---

# Ship Brief

Deliver this project's released Briefs one at a time. A Brief is a note in the `laboratory` vault, `briefs/<project>/<Title>.md`, with the sections Goal, Why, Scope, Out of scope, Acceptance, and References, where `<project>` is `project=` in `SETTINGS.conf`. Read it as a file; never edit it. Run every script from the repo's main checkout on the ship branch, `target=` in `SETTINGS.conf`; the scripts are in `.agents/skills/ship-brief/scripts/` and find the repo from their own location.

## Every invocation

This skill is invoked again and again: on a schedule, when a Brief is queued, and after each Brief. An invocation may find nothing to do, a Brief to start, or a run halfway through. So every invocation starts with `bash .agents/skills/ship-brief/scripts/next.sh`, never with step 1 and never from this conversation's memory alone. It prints one line, `<verb><TAB>...`, where `<brief>` is the note's absolute path, the Brief path everywhere below:

- `reply<TAB><text>`: reply with the text and stop, whatever this conversation remembers. Start and launch nothing.
- `start<TAB><brief>`: this Brief was just started. Deliver it from step 1.
- `resume<TAB><brief><TAB><where>`: a run is underway and its next move is yours. If this conversation is already making that move, carry on. Otherwise read the report note and continue from the first step it does not mark done. When `<where>` names a pipeline's last status entry, that step is step 4: act on the entry as `ship-spec`'s launch stage says for the message it logs, and never launch that Spec again.
- `escalate<TAB><brief><TAB><reason>`: [escalate](#deciding) as a stuck run, giving the reason. Never launch the Spec again, and remove nothing.
- `blocked<TAB><brief><TAB><text>`: the run waits for the answer to its escalation. When the message that invoked you carries that answer, continue as [escalating](#deciding) says. Otherwise reply with the text and stop.

A message Orca wakes you with from one of the run's workers (a `worker_done`, a `question`, or an `escalation`) is not a new invocation: it belongs to step 4 of the run underway.

## The vault

A Brief's `status` is its state: empty is a draft, `todo` is released with its body final, and `doing`, `blocked`, and `done` are set by the scripts, which sign every change with `owner=` from `SETTINGS.conf`. Reach the vault only through them. They read and write its files directly, so the Obsidian app need not be running; never use the `obsidian` CLI:

- `next.sh`: when no Brief is `doing` or `blocked`, it starts the oldest `todo` Brief whose every `dependency` is `done`, creating its report note and setting it to `doing`.
- `report-note.sh <read|write|set> <brief> ...` reads the report note, replaces its body with a file's contents (`write <brief> <body-file>`, frontmatter kept), or sets its version (`set <brief> version "<value>"`).
- `escalate.sh <ask|answer> <brief> "<text>"` records an escalation or its answer in the report note and sets the Brief `blocked` or back to `doing`.
- `close.sh <brief>` pushes the ship branch and sets the Brief `done` with the pushed sha.

A script that exits non-zero printed why: reply with what it printed and stop. In the middle of a run, add the step you were on, and continue from that step on the next invocation.

## Report note

`reports/<project>/<Title>.md` in the vault, created when the Brief started: the run's memory, and what Lester reads. Its sections are Steps, Specs, Decisions, Acceptance, and Escalations; each section's `%% ... %%` comment says what goes there. Orca wakes you between steps, your context may be compacted, and a new session may pick the run up, so on every turn read it first with `report-note.sh read`.

Update it after every step, Spec state change, and decision: write the whole body to a file under `.pipeline/` and run `report-note.sh write <brief> <file>`. Replace each comment with content as its section fills in. Write Steps as a plain list, one line per step: number, name, and `done`, `in progress`, or `not started`, with a short note. In this vault only manual Acceptance checks are Markdown tasks, so never put `- [ ]` anywhere else. The `base` property in its frontmatter is the commit the Brief's work started from: `Base` in the steps below.

## Deciding

You decide every question yourself, from Specs and the pipeline alike, except the three cases below. Pick the option that best serves the Brief's Goal and Why, stays inside Scope, and follows the repo's docs; then log it under Decisions with the Brief section or evidence it rests on.

**Escalate** only when:

1. **Stuck**: the same failure survives two attempts, or the way forward needs something the pipeline's hard rules forbid. Examples: a rebase conflict with work that is not yours, validation that keeps failing, a launch failure outside your own Specs, a rejected push.
2. **Outside the Brief**: the only way forward changes the Brief's Goal or an Acceptance criterion, does what Out of scope excludes, or needs credentials or an action outside the repo.
3. **Unmet**: an Acceptance criterion still fails after the second gap round (step 5). Ask whether to close with it left out or what to do instead.

To escalate: run `escalate.sh ask <brief> "<the question and its options>"`, which records it under Escalations and sets the Brief `blocked`, then ask for exactly what you need from Lester and end your turn. As an Orca worker, which you are when your prompt has a preamble with Task and Dispatch IDs, ask your coordinator with `ask`: its answer is Lester's decision. Otherwise ask in this conversation. Keep every worktree, branch, and worker. When the answer comes, run `escalate.sh answer <brief> "<the decision>"`, which records it and sets the Brief `doing`, and continue from where you stopped.

## Steps

1. **Start.** Read the Brief, every hub doc its References name, the repo's `AGENTS.md`, and the code the Brief's Scope touches.

2. **Cut Specs.** Read `.agents/skills/to-spec/SKILL.md` and follow its Process, lint included, with the Brief as the settled conversation. Every Spec is estimated at 5 Tickets or fewer, split along user-facing outcomes, and ordered with its `Depends on` list. Fill the template's `Brief:` line with the Brief's absolute path. Questions to-spec would ask, including every **decide** lint finding, are yours to decide; log each decision under Decisions.

3. **Commit.** Run `commit-specs.sh <spec-path>...` with the Specs in ship order. It commits each on its own, and refuses when the checkout is off the ship branch or holds any other change. Record the Specs and their order in the report note.

4. **Ship.** For each Spec in order, write its Tickets, then launch it:
   - **Tickets.** Read `.agents/skills/to-tickets/SKILL.md` and follow it for the Spec, here in the main checkout on the ship branch, just before you launch that Spec, so the Tickets describe the code as it is now. Questions to-tickets would ask are yours to decide; log each decision under Decisions. A Spec that needs more than 5 Tickets is a Spec to split: revise it and add the new Specs through step 2, commit them as in step 3, and record the new order. A Spec that is already `planned` with its Tickets committed, from an earlier session, needs no new Tickets.
   - **Launch.** Invoke the `ship-spec` skill with the Skill tool on `<spec-path> <brief-path>`, then end your turn. Orca wakes you with what the Spec's workers send; handle each as that skill's launch stage says. Launch the next Spec only after the current one is cleaned up, with `done` as its status file's last entry. Done when every Spec is `merged`.

5. **Verify.** Dispatch one fresh sub-agent with the repo path, the Brief path, `Base`, and the instructions in [acceptance-check.md](references/acceptance-check.md). Record every verdict under Acceptance, numbered as in the Brief: `pass` or `fail` with its evidence, and every `manual` criterion as a task, `- [ ] (manual) <number>: what Lester should check on the preview, and where`.
   - Any `fail` or Out of scope finding: start a gap round. Cut Specs that close exactly those gaps through step 2, then repeat steps 3 to 5 for them, marked `gap round N`. At most two gap rounds.
   - Done when no criterion is `fail`. A criterion still `fail` after the second gap round is an unmet run: [escalate](#deciding), naming each failing criterion and its evidence. Lester either accepts closing with those criteria left out, which you log under Decisions, or says what to do instead.

6. **Release.** Read `.agents/skills/bump-version/SKILL.md` and follow it with `Base` as the start, the Brief's title (its file name without `.md`), and every acceptance criterion Lester accepted as left out. Every delivered Brief is one release. Log each bump and its reason, or the "No version bump" line, under Decisions, and run `report-note.sh set <brief> version "<component> X.Y.Z, ..."`, or `"none"`.

7. **Report.** Bring the report note up to date: every step, Spec, decision, Acceptance verdict, and escalation. Nothing is committed for it; the report lives only in the vault.

8. **Close.** Mark this step done in the report note, then run `close.sh <brief>`, which sets it `done`. Close only when no criterion is `fail`, or Lester accepted leaving the failing ones out. It is the only push in the run; never push any other way, and never touch `main`. A rejected push is a stuck run: escalate. Then run `next.sh` again and act on its line: the next Brief may be waiting.
