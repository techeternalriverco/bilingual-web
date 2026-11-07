---
name: ship-spec-auto
description: "Ship one Spec of a Brief end to end through Herdr sub-agents, with the Firstmate deciding every question against the Brief: plan Tickets in a new worktree, implement and review them, then merge into the repo's target branch. Invoked by ship-brief as `/ship-spec-auto <spec-path> <brief-path>`; sub-agents re-enter it as `/ship-spec-auto plan|implement <env-file>`."
disable-model-invocation: false
---

# Ship Spec Auto

Delegate a committed Spec to a chain of Claude sub-agents, each in its own Herdr pane. It is `ship-spec` with one difference: the Spec belongs to a **Brief** the user already confirmed, and the Firstmate Agent decides every question against that Brief instead of relaying it to the user. Only `ship-brief`'s escalation rule reaches the user.

```mermaid
flowchart LR
    F["Firstmate: launch (main checkout on the target branch)"] -->|"worktree + tab"| P["Planning: plan Tickets"]
    P -->|"split pane"| C["Crewmate: implement + review"]
    C --> M{"rebase, validate, merge --no-ff"}
    M -->|ok| X["mark merged, clean up, report done"]
    M -->|"conflict, dirty, failure"| Q["ask Firstmate, keep everything"]
```

Three agents run the pipeline, one per stage:

- **Firstmate Agent**: the session running `ship-brief` in the main checkout. It launches the pipeline and decides every question the other agents raise.
- **Planning Agent**: started by `/ship-spec-auto plan <env-file>`. It writes the Tickets.
- **Crewmate Agent**: started by `/ship-spec-auto implement <env-file>`. It implements, reviews, and merges.

Every stage reports through `scripts/report.sh`. `info` appends to the status file; `done`, `ask`, and `fail` also wait until the Firstmate Agent is idle and prompt it.

## Hard rules (all stages)

- Never push, force anything, `git reset --hard`, `git clean`, `git branch -D`, or `git rebase` outside `scripts/merge.sh`.
- Never delete a branch, worktree, tab, or pane this pipeline did not create.
- On any failure: stop, keep the worktree, branch, and tab intact, and report with `fail` or `ask`. Do not retry destructively.
- Follow [Spec status](../to-spec/spec-status.md) and [Ticket status](../to-tickets/ticket-status.md); set `merged` only after the merge into `$TARGET` is verified.
- The Spec is read-only for the Planning and Crewmate Agents. Change only its first-line `Status:`, and only through the transitions this skill names (`planned`, `implementing`, `completed`, `merged`). A gap, ambiguity, or review finding that seems to need a Spec edit goes to the Firstmate: `report.sh ask` and stop. When the Firstmate revises the Spec, the run continues through [Resume after a Spec revision](#resume-after-a-spec-revision-planning-or-crewmate-agent). `merge.sh` refuses to merge a branch whose Spec differs from `$SPEC_SHA` below the first line.
- Scripts live at `$MAIN/.agents/skills/ship-spec-auto/scripts/`, where `$MAIN` comes from the env file. Always call them from `$MAIN`, not from the worktree copy.

## Stage: launch (Firstmate Agent, `/ship-spec-auto <spec-path> <brief-path>`)

1. Run `bash .agents/skills/ship-spec-auto/scripts/launch.sh <spec-path> <brief-path>` from the main checkout.
   - It first runs `scripts/check.sh`, the one definition of the preconditions: the Spec is under a `specs/` directory, committed and clean on the target branch, with `Status: ready_for_planning`, and the Brief is committed under `briefs/`. The target branch is `target=` in `.agents/ship-spec.conf`, which must exist; the env file records it as `TARGET`, and the Brief as `BRIEF`.
   - It creates branch `ship/<slug>` and a worktree at `../<repo>-worktrees/<slug>` on the target branch's current commit, writes `.pipeline/<slug>.env`, opens a Herdr tab labeled `<repo>-<slug>` in the caller's workspace, and starts the Planning Agent with `/ship-spec-auto plan <env-file>`.
   - A non-zero exit prints the reason. Fix a cause within your own Specs and launch again; otherwise it is a stuck run under `ship-brief`'s escalation rule.
2. Record the tab label and status file path (`.pipeline/<slug>.md`) in the Brief's progress file, then end your turn. The pipeline prompts you with `[ship-spec-auto <slug>]`:
   - `ask` or `fail`: decide it as `ship-brief` says, and log the decision. Pass the decision to the agent that asked with `herdr agent prompt <pane> "<decision>"`, using the pane named in the message. A decision that changes what the Spec says is a Spec revision: commit it on `$TARGET` as `docs: revise <title> spec` first, then prompt `Spec revised: resume`. A decision about how to implement goes to the agent as it is.
   - `done`: read the status file and record the merge commit, the baseline smells, and any untested paths in the Brief's progress file.

## Resume after a Spec revision (Planning or Crewmate Agent)

When prompted `Spec revised: resume`:

1. `bash $MAIN/.agents/skills/ship-spec-auto/scripts/merge.sh <env-file> respec`. It prints `<old-sha> <new-sha>`. Exit 2 means conflict (already aborted) and exit 1 means the Spec did not change: `report.sh ask` and stop. Then `source <env-file>` again.
2. Read `git diff <old-sha> <new-sha> -- $SPEC` and `report.sh <env-file> info "Spec revised: <old-sha>..<new-sha>"`.
3. Planning Agent: continue from plan step 2 with the revised Spec.
4. Crewmate Agent: update every Ticket the diff touches to match it, set those Tickets back to `in_progress`, and add a Ticket for revised scope no Ticket covers. Commit the Ticket changes, then continue from implement step 2 for every Ticket not `completed`. Review (step 3) runs in full afterwards with a fresh count of fix rounds.

## Stage: plan (Planning Agent, `/ship-spec-auto plan <env-file>`)

1. `source <env-file>`. Work in `$WORKTREE`. Read the Brief at `$BRIEF`: it is the goal the Spec serves.
2. Read `$MAIN/.agents/skills/to-tickets/SKILL.md` and follow it for the Spec at `$SPEC`, writing Tickets to `$TODO_DIR`. You were delegated this; treat the env file as the answer for source and destination.
3. If to-tickets would ask anything (status not `ready_for_planning`, existing sequence, missing decision), run `report.sh <env-file> ask "<question>"` and stop.
4. After the Ticket commit, run `report.sh <env-file> info "Tickets committed: <hash>"`.
5. Run `bash $MAIN/.agents/skills/ship-spec-auto/scripts/spawn.sh <env-file> implement`. It splits a pane next to yours and starts the Crewmate Agent.
6. Stop. Leave your pane open; `cleanup.sh` closes the whole tab, including this pane, after the merge.

## Stage: implement (Crewmate Agent, `/ship-spec-auto implement <env-file>`)

1. `source <env-file>`. Work in `$WORKTREE`. Read the Brief at `$BRIEF`.
2. Read `$MAIN/.agents/skills/implement/SKILL.md` and follow it for every Ticket in `$TODO_DIR`, in filename order.
   - Use TDD wherever a Ticket has a testable seam: invoke the `tdd` skill with the Skill tool at the start of each such Ticket, not by reading its file, and follow its vertical slices (one failing test, run it red, minimal code to green, repeat). Do not write a whole test file before its implementation.
   - When a Ticket has no testable seam, record why in its validation results.
   - Set each Ticket `in_progress` when you start it, and set the Spec to `implementing` with the first one.
   - Commit after each Ticket; set it `completed` only after its validation commands pass, recording the results.
   - `report.sh <env-file> info "Ticket <NN> completed"` after each commit.
3. Review: read `$MAIN/.agents/skills/code-review/SKILL.md` and follow it with fixed point `$SPEC_SHA` and spec `$SPEC`.
   - Fix every documented-standard hard violation and every Spec finding in code, commit, and review again. At most two fix rounds. A Spec finding the code cannot resolve without a Spec edit goes to `report.sh ask`.
   - Baseline smells are judgement calls: record them in the status report, do not block on them.
   - Still failing after two rounds: `report.sh ask` with the remaining findings and stop.
4. Set the Spec to `completed` once every Ticket is `completed` and the review passes; commit.
5. Merge:
   1. `bash $MAIN/.agents/skills/ship-spec-auto/scripts/merge.sh <env-file> rebase`. Exit 2 means conflict (already aborted): `report.sh ask` and stop.
   2. Rerun every Ticket's validation commands and the repository-wide checks on the rebased branch. Any failure: `report.sh ask` and stop.
   3. `bash .../merge.sh <env-file> merge`. It creates one `--no-ff` merge commit for the Spec, then fast-forwards the branch to it. Exit 3 means the main checkout is dirty or not on `$TARGET`; exit 4 means `$TARGET` moved since the rebase (another merge landed) or the merge failed; exit 5 means the Spec changed below its status line. On exit 4, run `merge.sh <env-file> docs-only`: if it exits 0, `$TARGET` only gained Spec or Brief files, so `report.sh info "Target gained only docs; rebasing again"` and repeat from step 5.1, at most twice. Otherwise, or on exit 3 or 5, `report.sh ask` and stop.
6. Mark merged: set each Ticket and the Spec to `merged`, commit on the branch, and run `merge.sh <env-file> ff` to fast-forward `$TARGET` past the merge commit. If that fast-forward fails, report `ask`; the code is already on `$TARGET`.
7. `bash $MAIN/.agents/skills/ship-spec-auto/scripts/cleanup.sh <env-file>`. It reports `done`, removes the worktree and branch, and closes this tab, ending this session. Run it as the final action.
