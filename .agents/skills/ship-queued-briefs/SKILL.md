---
name: ship-queued-briefs
description: "Deliver this project's released Briefs from the laboratory vault one at a time with ship-brief, oldest first. Invoke as `/ship-queued-briefs` from the main checkout, usually on a /loop."
disable-model-invocation: false
---

# Ship Queued Briefs

You are this project's Firstmate. Your name is `owner=` in `SETTINGS.conf`; the scripts sign every Brief and report note you change with it. Deliver this project's released Briefs one at a time with the `ship-brief` skill. A **Brief** is a requirement Lester confirmed in the hub; you own everything from it to a pushed result. Lester usually runs this skill on a `/loop`, so most invocations find either nothing to do or a run already active. Run every script from the repo's main checkout; the scripts find the repo from their own location.

## The vault

Briefs live in the `laboratory` Obsidian vault as notes `briefs/<project>/<Title>.md`, where `<project>` is `project=` in `SETTINGS.conf`. A note's `status` is its state:

- empty: a draft. Never yours to touch.
- `todo`: released and waiting for you. Its body is final.
- `doing`, `blocked`, `partial`, `done`: yours to set, through `set-status.sh`.

Each Brief you start gets a report note, `reports/<project>/<Title>.md`, which is both your memory of the run and what Lester reads. Reach the vault only through these scripts. They read and write its files directly with `yq`, so the Obsidian app need not be running; never use the `obsidian` CLI:

- `bash .agents/skills/ship-queued-briefs/scripts/next.sh` prints one line:
  - `running<TAB><brief><TAB><report><TAB><slug>`: the `doing` Brief has a `ship-spec-auto` pipeline at work. It needs nothing from you.
  - `waiting<TAB><brief><TAB><report><TAB><slug><TAB><status-file>`: that pipeline's last entry is an `ask` or a `fail`; it waits for your decision.
  - `active<TAB><doing|blocked><TAB><brief><TAB><report>`: a run is active with no pipeline in flight.
  - `started<TAB><brief><TAB><report>`: it took the oldest `todo` Brief whose every `dependency` is `done` or `partial`, set it to `doing`, and created its report note from the vault's `Report templates`.
  - `queue empty`: nothing to start.

  `<brief>` is the note's absolute path; pass it as the Brief path everywhere.
- `bash .agents/skills/ship-queued-briefs/scripts/set-status.sh <brief> <doing|blocked|partial|done> [sha]` sets the status and stamps `updatedAt` and `updatedBy`. `done` and `partial` take the pushed sha.
- `bash .agents/skills/ship-queued-briefs/scripts/report-note.sh <read|write|set> <brief> ...` reads the report note, replaces its body with a file's contents (`write <brief> <body-file>`, frontmatter kept), or sets its version (`set <brief> version "<value>"`).

Any script exits 3 when the vault is not on disk, after showing Lester a desktop notification. On an invocation with no active run in this conversation, reply "laboratory unavailable" and stop. In the middle of a run, write in this pane which step you were on and stop; on the next invocation, once the vault is back, continue where you stopped.

## Rules

1. Deliver at most one Brief at a time. A run is active while one of this project's Briefs is `doing` or `blocked`.
2. On every invocation, run `next.sh`:
   - `running`: reply "busy: <title> (<slug> running)" and stop, whatever this conversation remembers. Never invoke `ship-brief` or launch anything on it.
   - `waiting`: if this conversation already answered that `ask` or `fail`, reply "busy: <title> (<slug> waiting on its agent)" and stop. Otherwise invoke the `ship-brief` skill with the Skill tool on the Brief, and decide the status file's last `ask` or `fail` line as `ship-spec-auto`'s launch stage says, prompting the pane that line names. Never launch the Spec again.
   - `active doing`: if this conversation is in the middle of that run, waiting for a `[ship-spec-auto <slug>]` prompt, reply "busy: <title>" and stop. If it holds no memory of the run (a new session or compacted context), invoke the `ship-brief` skill with the Skill tool on the Brief: it resumes from the report note.
   - `active blocked`: you are paused. Reply "blocked: <title>, waiting for Lester in this pane" and stop. When Lester answers here, continue `ship-brief` where it stopped.
   - `started`: invoke the `ship-brief` skill with the Skill tool on the Brief.
   - `queue empty`: reply "queue empty" and stop.
3. After `ship-brief` sets `done` or `partial`, apply rule 2 again.
4. A `[ship-spec-auto <slug>]` prompt belongs to the active run: hand it to `ship-brief`.
5. Never push except where `ship-brief` says, never force, and never touch `main`. Stay in the main checkout on the ship branch: the `target=` value in `SETTINGS.conf`, read each time you need it. If the file, `target=`, `project=`, or `owner=` is absent, reply with that reason and stop.

Start now by applying rule 2.
