---
name: ship-spec-auto
description: "Ship one Spec of a Brief end to end through Herdr sub-agents, with the Firstmate deciding every question against the Brief: plan Tickets in a new worktree, implement and review them, then merge into the repo's target branch. Invoked by ship-brief as `/ship-spec-auto <spec-path> <brief-path>`; sub-agents re-enter it as `/ship-spec-auto plan|implement|review <env-file>` (pi: `/skill:ship-spec-auto ...`)."
disable-model-invocation: false
---

# Ship Spec Auto

Delegate a committed Spec to a chain of sub-agents, each in its own Herdr pane: Claude plans and reviews, and the implement agent (pi by default) writes the code. It is `ship-spec` with one difference: the Spec belongs to a **Brief** the user already confirmed, and the Firstmate Agent decides every question against that Brief instead of relaying it to the user. Only `ship-brief`'s escalation rule reaches the user.

```mermaid
flowchart LR
    F["Firstmate: launch (main checkout on the target branch)"] -->|"worktree + tab"| P["Planning: plan Tickets"]
    P -->|"split pane"| I["Implement (pi): Tickets"]
    I -->|"split pane"| R["Review (Claude): review"]
    R -->|"findings / Spec revision"| I
    I -->|"fixes committed"| R
    R --> M{"rebase, validate, merge --no-ff"}
    M -->|ok| X["mark merged, clean up, report done"]
    M -->|"conflict, dirty, failure"| Q["ask Firstmate, keep everything"]
```

Four agents run the pipeline:

- **Firstmate Agent**: the session running `ship-brief` in the main checkout. It launches the pipeline and decides every question the other agents raise.
- **Planning Agent** (Claude): started by `/ship-spec-auto plan <env-file>`. It writes the Tickets.
- **Implement Agent**: started by `/ship-spec-auto implement <env-file>` on `implement_agent` from `SETTINGS.conf`: `pi` (default, started as `/skill:ship-spec-auto implement <env-file>` with `--model <implement_model>`, default `openai-codex/gpt-6.1-sol:high`) or `claude`. It writes every line of code in the run.
- **Review Agent** (Claude): started by `/ship-spec-auto review <env-file>`. It reviews, then rebases and merges. It never edits code: every code change, from review findings to a Spec revision, goes back to the Implement Agent.

Every stage reports to the Firstmate through `scripts/report.sh`. `info` appends to the status file; `done`, `ask`, and `fail` also wait until the Firstmate Agent is idle and prompt it. `report.sh` finds the Firstmate by its Herdr agent name, `owner=` in `SETTINGS.conf` in lowercase, and falls back to the pane it launched from, so a restarted Firstmate still hears the run. Every prompt between agents goes through `scripts/prompt.sh`, which confirms the receiving agent started working and presses Enter again, at most twice, when the text sat unsent; a prompt that still never takes logs a `[stalled]` line in the status file, and a stalled handoff or spawn reaches the Firstmate as an `ask`. The Implement and Review Agents hand work to each other through `scripts/handoff.sh`, which logs the handoff in the status file, waits until the other agent is idle, and prompts it with `[ship-spec-auto <slug>] <message>`. Both panes stay open until `cleanup.sh` closes the tab.

## Hard rules (all stages)

- Never push, force anything, `git reset --hard`, `git clean`, `git branch -D`, or `git rebase` outside `scripts/merge.sh`.
- Never delete a branch, worktree, tab, or pane this pipeline did not create.
- On any failure: stop, keep the worktree, branch, and tab intact, and report with `fail` or `ask`. Do not retry destructively.
- Follow [Spec status](../to-spec/spec-status.md) and [Ticket status](../to-tickets/ticket-status.md); set `merged` only after the merge into `$TARGET` is verified.
- The Review Agent changes no code and no Ticket content: only `Status:` lines, review findings files, and the merge through `scripts/merge.sh`.
- The Spec is read-only for the Planning, Implement, and Review Agents. Change only its first-line `Status:`, and only through the transitions this skill names (`planned`, `implementing`, `completed`, `merged`). When an approach the Spec names fails in practice and no behaviour, interface, invariant, test seam, or Brief Acceptance criterion changes, the Implement Agent switches approach without a Spec edit and logs it: `report.sh info "Approach changed: <what> because <evidence>"`. A gap, ambiguity, or review finding that touches the contract goes to the Firstmate: `report.sh ask` and stop. When the Firstmate revises the Spec, the run continues through [Resume after a Spec revision](#resume-after-a-spec-revision). `merge.sh` refuses to merge a branch whose Spec differs from `$SPEC_SHA` below the first line.
- Scripts live at `$MAIN/.agents/skills/ship-spec-auto/scripts/`, where `$MAIN` comes from the env file. Always call them from `$MAIN`, not from the worktree copy.
- Every browser you open yourself (to debug, confirm a page by eye, or trace performance) is ego lite: run `ego-browser skill` first and follow its guide. The repo's committed end-to-end tests run on their own Playwright as they are. ego lite is Chromium only, so a check that needs Safari or WebKit runs through those tests or becomes a manual check after merge.

## Stage: launch (Firstmate Agent, `/ship-spec-auto <spec-path> <brief-path>`)

1. Run `bash .agents/skills/ship-spec-auto/scripts/launch.sh <spec-path> <brief-path>` from the main checkout.
   - It first runs `scripts/check.sh`, the one definition of the preconditions: the Spec is under a `specs/` directory, committed and clean on the target branch, with `Status: ready_for_planning`, and the Brief is a `doing` note under the vault's `briefs/<project>/`, given by absolute path, with `project=` from `SETTINGS.conf`. The target branch is `target=` in `SETTINGS.conf`, which must exist; the env file records it as `TARGET`, and the Brief as `BRIEF`.
   - It creates branch `ship/<slug>` and a worktree at `../<repo>-worktrees/<slug>` on the target branch's current commit, writes `.pipeline/<slug>.env`, opens a Herdr tab labeled `<repo>-<slug>` in the caller's workspace, and starts the Planning Agent with `/ship-spec-auto plan <env-file>`.
   - A non-zero exit prints the reason. Fix a cause within your own Specs and launch again; otherwise it is a stuck run under `ship-brief`'s escalation rule.
2. Record the tab label and status file path (`.pipeline/<slug>.md`) in the Brief's report note. Then end your turn. The pipeline prompts you with `[ship-spec-auto <slug>]`:
   - `ask` or `fail`: decide it as `ship-brief` says, and log the decision. Pass the decision to the agent that asked with `bash .agents/skills/ship-spec-auto/scripts/prompt.sh <pane> "<decision>" <status-file>`, using the pane named in the message, or in the status file's `ask` or `fail` line, `(pane <id>)`, when you only have that. A decision that changes what the Spec says is a Spec revision: commit it on `$TARGET` as `docs: revise <title> spec` first, then prompt `Spec revised: resume`. A decision about how to implement goes to the agent as it is; the Review Agent forwards any decision that needs a code change to the Implement Agent.
   - `done`: read the status file and record the merge commit, the baseline smells, and any untested paths in the Brief's report note.

## Resume after a Spec revision

When prompted `Spec revised: resume`:

- **Review Agent**: run `bash $MAIN/.agents/skills/ship-spec-auto/scripts/handoff.sh <env-file> implement "Spec revised: resume"` and end your turn. The Implement Agent resumes and hands the work back for a full review.
- **Planning or Implement Agent**:

1. `bash $MAIN/.agents/skills/ship-spec-auto/scripts/merge.sh <env-file> respec`. It prints `<old-sha> <new-sha>`. Exit 2 means conflict (already aborted) and exit 1 means the Spec did not change: `report.sh ask` and stop. Then `source <env-file>` again.
2. Read `git diff <old-sha> <new-sha> -- $SPEC` and `report.sh <env-file> info "Spec revised: <old-sha>..<new-sha>"`.
3. Planning Agent: continue from plan step 2 with the revised Spec.
4. Implement Agent: update every Ticket the diff touches to match it, set those Tickets back to `in_progress`, and add a Ticket for revised scope no Ticket covers. Commit the Ticket changes, then continue from implement step 2 for every Ticket not `completed`. When they are all `completed`, if a Review Agent is already running (`REVIEW_PANE` is set in the env file), run `handoff.sh <env-file> review "Spec revised and implemented: review in full"` instead of implement step 3; review then runs in full with a fresh count of fix rounds.

## Stage: plan (Planning Agent, `/ship-spec-auto plan <env-file>`)

1. `source <env-file>`. Work in `$WORKTREE`. Read the Brief at `$BRIEF`: it is the goal the Spec serves.
2. Read `$MAIN/.agents/skills/to-tickets/SKILL.md` and follow it for the Spec at `$SPEC`, writing Tickets to `$TODO_DIR`. You were delegated this; treat the env file as the answer for source and destination.
3. If to-tickets would ask anything (status not `ready_for_planning`, existing sequence, missing decision), run `report.sh <env-file> ask "<question>"` and stop.
4. After the Ticket commit, run `report.sh <env-file> info "Tickets committed: <hash>"`.
5. Run `bash $MAIN/.agents/skills/ship-spec-auto/scripts/spawn.sh <env-file> implement`. It splits a pane next to yours and starts the Implement Agent on `$IMPLEMENT_AGENT`.
6. Stop. Leave your pane open; `cleanup.sh` closes the whole tab, including this pane, after the merge.

## Stage: implement (Implement Agent, `/ship-spec-auto implement <env-file>`)

You write every line of code in this run. You may be pi or Claude; the steps are the same.

1. `source <env-file>`. Work in `$WORKTREE`. Read the Brief at `$BRIEF`.
2. Read `$MAIN/.agents/skills/implement/SKILL.md` and follow it for every Ticket in `$TODO_DIR`, in filename order, except its full-suite, review, and commit steps: the full suite runs once, in the Review Agent's merge step; review is the Review Agent's; and you commit per Ticket as below.
   - Use TDD wherever a Ticket has a testable seam: at the start of each such Ticket, load the `tdd` skill (Claude: the Skill tool; pi: read `$MAIN/.agents/skills/tdd/SKILL.md`) and follow its vertical slices (one failing test, run it red, minimal code to green, repeat). Do not write a whole test file before its implementation.
   - When a Ticket has no testable seam, record why in its validation results.
   - Set each Ticket `in_progress` when you start it, and set the Spec to `implementing` with the first one.
   - Commit after each Ticket; set it `completed` only after its validation commands pass, recording the results.
   - `report.sh <env-file> info "Ticket <NN> completed"` after each commit.
3. Run `bash $MAIN/.agents/skills/ship-spec-auto/scripts/spawn.sh <env-file> review`. It splits a pane next to yours and starts the Review Agent. Then end your turn and keep this pane open.
4. When prompted `[ship-spec-auto <slug>] Fix the findings in <file>`: `source <env-file>` again, fix every finding in the file in code, rerun the affected Tickets' validation commands, commit as `fix: <summary>`, then run `handoff.sh <env-file> review "Fixes committed for <file>: review again"` and end your turn. A finding you cannot fix without a Spec edit: `report.sh ask` and stop.
5. When prompted `Spec revised: resume`: follow [Resume after a Spec revision](#resume-after-a-spec-revision).

## Stage: review (Review Agent, `/ship-spec-auto review <env-file>`)

You review and merge. You change no code: every code change goes to the Implement Agent through `handoff.sh <env-file> implement`.

1. `source <env-file>`. Work in `$WORKTREE`. Read the Brief at `$BRIEF`.
2. Review: read `$MAIN/.agents/skills/code-review/SKILL.md` and follow it with fixed point `$SPEC_SHA` and spec `$SPEC`.
   - Write every documented-standard hard violation and every Spec finding to `$MAIN/.pipeline/<slug>.review-<N>.md`, where `<N>` is the fix round (1 or 2). Run `handoff.sh <env-file> implement "Fix the findings in <that file>"` and end your turn. When prompted that the fixes are committed, review again. At most two fix rounds.
   - A Spec finding the code cannot resolve without a Spec edit goes to `report.sh ask`.
   - An `Approach changed` entry in the status file is a Spec finding only when the new approach breaks the contract.
   - Baseline smells are judgement calls: record them in the status report, do not block on them.
   - Still failing after two rounds: `report.sh ask` with the remaining findings and stop.
   - When prompted `Spec revised and implemented: review in full`, run this step again from the start with a fresh count of fix rounds.
3. Set the Spec to `completed` once every Ticket is `completed` and the review passes; commit.
4. Merge:
   1. `bash $MAIN/.agents/skills/ship-spec-auto/scripts/merge.sh <env-file> rebase`. Exit 2 means conflict (already aborted): `report.sh ask` and stop.
   2. Run the repository-wide checks, the full suite, once on the rebased branch, through the machine-wide lock so one full suite runs at a time across every repo: `bash $MAIN/.agents/skills/ship-spec-auto/scripts/suite-lock.sh "$LABEL" <command>`, for example `bash -c 'cd web && npm test && npm run build && npm run test:browsers'`. It waits up to 30 minutes for the lock; exit 75 means it is still held: `report.sh ask` and stop. Any failure: `report.sh ask` and stop.
   3. `bash .../merge.sh <env-file> merge`. It creates one `--no-ff` merge commit for the Spec, then fast-forwards the branch to it. Exit 3 means the main checkout is dirty or not on `$TARGET`; exit 4 means `$TARGET` moved since the rebase (another merge landed) or the merge failed; exit 5 means the Spec changed below its status line. On exit 4, run `merge.sh <env-file> docs-only`: if it exits 0, `$TARGET` only gained Spec or Brief files, so `report.sh info "Target gained only docs; rebasing again"`, run step 4.1, and repeat this step without rerunning the full suite, at most twice. Otherwise, a rebase conflict, or exit 3 or 5: `report.sh ask` and stop.
5. Mark merged: set each Ticket and the Spec to `merged`, commit on the branch, and run `merge.sh <env-file> ff` to fast-forward `$TARGET` past the merge commit. If that fast-forward fails, report `ask`; the code is already on `$TARGET`.
6. `bash $MAIN/.agents/skills/ship-spec-auto/scripts/cleanup.sh <env-file>`. It reports `done`, removes the worktree and branch, and closes this tab with both panes, ending this session. Run it as the final action.
