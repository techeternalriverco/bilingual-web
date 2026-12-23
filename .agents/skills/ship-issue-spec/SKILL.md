---
name: ship-issue-spec
description: "Ship a planned Spec through Orca implementation, review, and merge. Called by ship-issue with <spec-path> <issue-url>."
disable-model-invocation: false
---

# Ship Issue Spec

Delegate a committed Spec to two Orca workers in one worktree: the Implement worker (pi by default) writes the code, and the Review worker (Antigravity by default) reviews and merges it. The Firstmate has already written and committed the Spec's Tickets. The Firstmate records decisions, blockers, and delivery in the issue progress comment. Only Lester can authorize changes to issue acceptance.

```mermaid
flowchart LR
    F["Firstmate: Tickets, then launch (main checkout on the target branch)"] -->|"worktree + worker"| I["Implement (pi): Tickets"]
    I -->|"worker_done"| F
    F -->|"advance.sh: worker"| R["Review (Antigravity): review"]
    R -->|"worker_done: findings"| F
    F -->|"advance.sh: handoff"| I
    R --> M{"merge.sh land: rebase, validate, merge --no-ff"}
    M -->|ok| X["mark merged, worker_done; advance.sh cleans up"]
    M -->|"conflict, dirty, failure"| Q["ask Firstmate, keep everything"]
```

Three agents run the pipeline:

- **Firstmate**: the session running `ship-issue` in the main checkout. It writes the Tickets, launches the pipeline, is the coordinator of both workers, passes work between them, and decides every question they raise.
- **Implement worker**: an Orca worker on `implement_agent` from `SETTINGS.conf` (`pi`, `claude`, or `antigravity`; default `pi`) with `implement_model` (`<model>[:<effort>]`, default `openai-codex/gpt-6.1-sol:high`). It writes every line of code in the run.
- **Review worker**: an Orca worker on `review_agent` from `SETTINGS.conf` (`antigravity`, `claude`, or `pi`; default `antigravity`) with required `review_model` (`<model>[:<effort>]`, e.g. `gemini-4-neon:medium`). It reviews, then merges. It never edits code: every code change, from review findings to a Spec revision, goes back to the Implement worker through the Firstmate.

Scripts live at `$MAIN/.agents/skills/ship-issue-spec/scripts/` (`$S` below), where `$MAIN` comes from the env file. Always call them from there, not from the worktree copy. Each prints its reason on stderr when it exits non-zero.

The workers never talk to each other. Each one talks to the Firstmate, its coordinator, in two ways, and Orca wakes the Firstmate with both:

- **A question**: `bash $S/report.sh <env-file> ask <implement|review> "<question>"` with your own stage, then end your turn. It logs the question and asks the Firstmate; Orca wakes you with the answer. Exit 3: the question is logged but Orca refused it; ask as your Orca preamble says.
- **A report**: when a piece of work ends, run `bash $S/report.sh <env-file> report <code> [args]`. It checks the code's precondition, logs the report, and prints its text; send `worker_done` with exactly that text as your Orca preamble says, and end your turn. Exit 2 means the precondition is not met and nothing was logged: fix what it names, or `ask`. The codes are in each stage below; `report failed <implement|review> "<what failed>"` reports a failure you cannot resolve.

`report.sh <env-file> info "<message>"` only logs progress. Every entry goes to the run's status file, `status.md` in the run folder (`$RUN_DIR` in the env file), which is the run's memory: a run whose last entry is a `report` or an `ask` waits on the Firstmate. So does one whose last entry is a `fail`, which no worker writes: only `launch.sh` logs it, when the Implement worker did not start. Orca also wakes the Firstmate with an `escalation` when a worker stops without `worker_done`.

## Hard rules (all stages)

- Never push, force anything, `git reset --hard`, `git clean`, `git branch -D`, or `git rebase` outside `scripts/merge.sh`.
- Never delete a branch or worktree this pipeline did not create, and never stop a worker that is not this run's.
- On any failure: stop, keep the worktree and branch intact, and `report.sh ask`. Do not retry destructively.
- The Review worker changes no code and no Ticket content: it writes review findings files and runs `merge.sh land`.
- The Spec is read-only for the Implement and Review workers. Status lines change only through this skill's scripts, or, for a Ticket a Spec revision touches, `bash $MAIN/.agents/skills/to-tickets/scripts/set-status.sh <ticket-path> <status>`; never by hand.
- When an approach the Spec names fails in practice and no behaviour, interface, invariant, or source Acceptance criterion changes, the Implement worker switches approach without a Spec edit and logs it: `report.sh <env-file> info "Approach changed: <what> because <evidence>"`.
- A gap, ambiguity, or review finding that touches the contract goes to the Firstmate: `report.sh ask` and stop. When the Firstmate revises the Spec, the run continues through [Resume after a Spec revision](#resume-after-a-spec-revision).
- Every browser you open yourself (to debug, confirm a page by eye, or trace performance) is ego lite: run `ego-browser skill` first and follow its guide. The repo's committed end-to-end tests run on their own Playwright as they are. ego lite is Chromium only, so a check that needs Safari or WebKit runs through those tests or becomes a manual check after merge.

## Stage: launch (Firstmate)

Load the `orchestration` skill first: it tells you how Orca wakes a coordinator and how to read what a worker sent.

1. Run `bash .agents/skills/ship-issue-spec/scripts/launch.sh <spec-path> <issue-url>` for an open, claimed issue in the same repository, from the main checkout. It runs `scripts/check.sh`, the one definition of the preconditions; has Orca create branch `ship/<slug>` and a worktree on the target branch's current commit; creates the run folder `.pipeline/.issues/<number>/<Spec folder>/`, which holds every file of the run, and writes the env file `run.env` and the status file `status.md` in it; and starts the Implement worker.
   - Exit 1: nothing was created. Fix a cause within your own Specs and launch again; otherwise it is a stuck run under the caller's escalation rule.
   - Exit 2: the Implement worker did not start. The worktree, branch, and env file stay, and the status file's last entry is a `fail`. Fix the cause, then `bash .agents/skills/ship-issue-spec/scripts/spawn.sh <env-file> implement`; never launch again: the branch exists. The same failure twice is a stuck run.
2. Record the env file and status file paths in the caller's delivery record. Then end your turn: Orca wakes you. Handle each wake by what it is; the status file's last entry says the same when you hold no memory of the run.

   | Orca wakes you with | Do |
   | --- | --- |
   | A `worker_done` | `bash .agents/skills/ship-issue-spec/scripts/advance.sh <env-file>`, then end your turn. It reads the last entry and runs the next step: starts the Review worker, hands findings to the Implement worker, hands fixes back for review, or, after `Merged into <target> at <sha>`, removes the worktree and branch and logs `done`; then read the status file and record the merge commit and any untested paths in the caller's delivery record. The Spec is shipped. Exit 2: a worker has the move; wait. Exit 3: the last entry is a question, a `fail`, a `Failed in <stage>: ...` report, or a `Fix rounds exhausted: ...` report: decide it; follow the caller’s policy for the last as [Review exhaustion](#review-exhaustion) says; a failure report has no message to reply to, so pass your answer to that stage with `handoff.sh <env-file> <stage> "<answer>"`, and recover a `fail` as step 1 says. Exit 4: the run is done. Exit 5: a report it does not know: treat it as a question. Exit 6: the step it ran failed and nothing advanced: fix the cause and run it again. |
   | A `question` (an `ask`) | Decide it under the caller’s authority, and log the decision. When it changes the Spec, check and commit the revision on `$TARGET` first, as [Resume after a Spec revision](#resume-after-a-spec-revision) says. Then `bash .agents/skills/ship-issue-spec/scripts/decide.sh <env-file> <message-id> <spec\|code\|answer> "<decision>"`: `spec` for a Spec revision, `code` for a code change, `answer` for neither. It finds who asked, replies, and, when the Review worker asked for a Spec or code change, hands the work to the Implement worker. Exit 1: no open question, or a usage error. Exit 2: the Spec on `$TARGET` is unchanged; commit the revision first. Exit 3: Orca refused the reply; the question is still open. Exit 4: the reply went out but the handoff failed: run the `handoff.sh` command it prints, not `decide.sh` again. |
   | An `escalation`: a worker stopped without `worker_done` | Inspect `worker-read` and `status.md`. When the worker is idle without a report, run `bash .agents/skills/ship-issue-spec/scripts/recover.sh <env-file> nudge <implement\|review> "<guidance>"`; yield only on exit 0 (verified `working`). On exit 2 (wedged `idle`) or exit 3 (`exited`), run `bash .agents/skills/ship-issue-spec/scripts/recover.sh <env-file> respawn <implement\|review> "<reason>"`. On exit 4 (respawn limit reached) or any stop/respawn failure, keep the worktree and branch and escalate as a blocker under the caller's escalation rule. |

## Resume after a Spec revision

The Firstmate revises the Spec on `$TARGET`. Before committing the revision:

1. On the target checkout, run the installed checker until it prints `OK`: `.agents/skills/issue-to-spec/scripts/check-spec.sh --revision --issue "$SOURCE_REF" <spec-path>` for an issue.
2. For contract changes, rerun that planner's independent lint with the source and sibling Specs. Resolve findings within the caller's authority, log decisions in its delivery record, and recheck after edits. For an issue, wait for Lester before revising acceptance and cite the decision in the revision.
3. Commit the revised Spec alone on `$TARGET`. For a worker question, continue with `decide.sh <env-file> <message-id> spec "<decision>"`. For a final review report there is no question ID: hand off to the existing Implement worker instead.

Then the Implement worker brings the branch and Tickets up to it, and the Review worker reviews in full.

- **Review worker**: when answered `Spec revised: wait for the handoff`, end your turn without a report. You review in full when handed `Spec revised and implemented: review in full: review again`.
- **Implement worker**, when handed or answered `Spec revised: resume`:

1. `bash $S/merge.sh <env-file> respec`. It commits uncommitted work as a checkpoint, rebases the branch onto `$TARGET`, moves `SPEC_SHA`, sets a `completed` Spec back to `implementing`, logs the revision, and prints `<old-sha> <new-sha>` and then the Spec's diff. Exit 2 means conflict (already aborted) and exit 1 means the Spec did not change: `report.sh ask` and stop. Then `source <env-file>` again.
2. Update every Ticket the diff touches to match it and set those Tickets back to `in_progress`, and add a Ticket for revised scope no Ticket covers. Commit the Ticket changes, then continue from implement step 2 for every Ticket not `completed`. When they are all `completed`, `report.sh <env-file> report respec-implemented`.

## Review exhaustion

Fix rounds are capped per Spec, over the whole run; a Spec revision resets nothing. Up to 3 rounds run; findings left after them reach the Firstmate once as a question, `Fix round limit reached: decide the remaining findings in <file>`, decided under the caller's rules. Up to 3 more rounds run. A final `exhausted` report names the remaining findings; `advance.sh` stops without dispatching another worker. For an issue, preserve the run and report the findings on GitHub. If acceptance must change, wait for Lester's explicit decision. Record the answer and resume the same worker with the decision (or a checked, committed Spec revision and `Spec revised: resume`); review against the authorized contract.

## Stage: implement (Implement worker)

You write every line of code in this run. Regardless of which agent runs this stage, the steps are the same. A message that hands you work names the env file; when you hold no memory of the run, the status file and the Tickets' statuses say where it stands.

1. `source <env-file>`. Work in `$WORKTREE`. Read the source at `$SOURCE_FILE` and the Spec at `$SPEC`. A new worktree has no installed dependencies: install them as the repo's docs say (for example `npm ci` in each package folder) before the first test run, without asking.
2. Implement every Ticket in `$TODO_DIR`, in filename order. You run no full test suite and no review: the full suite runs once, in the Review worker's merge step, and review is the Review worker's.
   - Start each Ticket with `bash $S/ticket.sh <env-file> start <NN>`, its two-digit number. It sets the Ticket `in_progress`, and the Spec `implementing` with the first one.
   - Before you write, change, or delete any test, load the `tdd` skill (read `$MAIN/.agents/skills/tdd/SKILL.md`, or use your agent's skill loader) and follow it.
   - Use TDD wherever a Ticket has a testable seam: follow the skill's vertical slices (one failing test, run it red, minimal code to green, repeat). Do not write a whole test file before its implementation.
   - While you work, run the repo's typecheck and the test files you touch.
   - When a Ticket has no testable seam, record why in its validation results.
   - Finish each Ticket in this order: run its validation commands, record the results in the Ticket, commit the code and the Ticket together, then `bash $S/ticket.sh <env-file> done <NN>`. It refuses (exit 2) while anything is uncommitted, sets the Ticket `completed` in a commit of its own, and logs it.
   - After the last Ticket, run `bash $MAIN/.agents/skills/tdd/scripts/new-e2e-tests.sh $SPEC_SHA`. Remove every end-to-end test it lists that no Ticket asks for, and commit.
3. `report.sh <env-file> report tickets-implemented` and end your turn. The Firstmate starts the Review worker.
4. When handed `Fix the findings in <file>`: `source <env-file>` again, fix every finding in the file in code, rerun the affected Tickets' validation commands, commit as `fix: <summary>`, then `report.sh <env-file> report fixes <file>` and end your turn. A finding you believe is wrong, that conflicts with a rule of the repo, or that you cannot fix without a Spec edit: fix and commit the rest first, then `report.sh ask` with the evidence and stop; finish this step as the answer says.
5. When handed `Apply the decision: <decision>`: `source <env-file>` again, make the change in code, rerun the affected validation commands, commit as `fix: <summary>`, then `report.sh <env-file> report decision-applied "<summary>"` and end your turn.
6. When handed or answered `Spec revised: resume`: follow [Resume after a Spec revision](#resume-after-a-spec-revision).

## Stage: review (Review worker)

You review and merge. You change no code: every code change goes to the Implement worker through the Firstmate. A message that hands you work names the env file; when you hold no memory of the run, the status file and the `review-<N>.md` files in the run folder say where it stands.

An answer that ends with `wait for the handoff` means the Implement worker changes code or the Spec first: end your turn without a report. The Firstmate hands the result back to you as `<report>: review again`.

1. `source <env-file>`. Work in `$WORKTREE`. Read the source at `$SOURCE_FILE`. For issue revisions, consult the recorded decision on the source issue as well.
2. Review:
   1. Run `bash $S/review-inputs.sh <env-file>`. Read `$MAIN/.agents/skills/code-review/SKILL.md` and follow it with the fixed point and spec it prints, passing its rule sources, and its new end-to-end tests, unless it prints `none`, to hold against the spec.
   2. An `Approach changed` entry in the status file is a Spec finding only when the new approach breaks the contract. A Spec finding the code cannot resolve without a Spec edit goes to `report.sh ask`.
   3. When the review has findings, run `bash $S/review-file.sh <env-file> <report>` on its checked report, the file `check-findings.sh` passed. It prints the review file it wrote and counts the Spec's fix rounds, as [Review exhaustion](#review-exhaustion) says. Exit 0: `report.sh <env-file> report findings <that file>` and end your turn. Exit 2: the report fails `check-findings.sh`; repair it as code-review says. Exit 3: the round limit is reached and it asked the Firstmate with that file: end your turn; Orca wakes you with the answer. Exit 4: the same ask is logged but Orca refused it: ask as your Orca preamble says, with the question it printed. Exit 5: the second limit is reached: `report.sh <env-file> report exhausted <that file>` and end your turn.
   4. When handed `Fixes committed for <file>: review again`, review the fixes against that file's findings and the rest of the branch. Findings go through sub-step 2.3; with none, continue from step 3.
   5. When handed `Spec revised and implemented: review in full: review again`, run this step again from the start.
   6. When handed `Decision applied: <summary>: review again`, review the commits since your last review against the decision. Findings go through sub-step 2.3; with none, continue from step 3.
3. Land: `bash $S/merge.sh <env-file> land <command>`, where the command is the repository-wide checks, the full suite, as the repo's docs give them, for example `merge.sh <env-file> land bash -c 'cd web && npm test && npm run build && npm run test:browsers'`. It sets the Spec `completed`, rebases, runs the full suite once, merges with one `--no-ff` commit, rebases and merges again when `$TARGET` moved meanwhile, sets every Ticket and the Spec `merged`, and fast-forwards `$TARGET`. It prints the merge commit last. It is safe to run again after a failure is resolved: it skips what is done.
   - The suite can run longer than 10 minutes. Run `land` so it will not hit a short foreground command timeout—in the background where your shell tool requires it, waiting for completion notifications rather than polling. Install the dependencies first only if the worktree lacks them, as implement step 1 says, without asking.
   - Exit 9: the full suite failed. `report.sh ask` and stop; the question names the log file it printed, the failing tests, and whether `git diff --name-only $SPEC_SHA...HEAD` touches them.
   - Exit 8: a Ticket is not `completed`, or the Spec is not `implementing` or `completed`; exit 2: rebase conflict (already aborted); exit 3: the main checkout has uncommitted changes to tracked files or is not on `$TARGET`; exit 4: `$TARGET` kept moving or the merge failed; exit 5: the Spec changed below its status line; exit 6: the branch's HEAD did not pass the suite; exit 7: the worktree has uncommitted changes. Each: `report.sh ask` and stop. Once the merge commit is on `$TARGET`, the code is merged whatever fails after it; `land` again finishes the rest.
   - For recovery, the steps also run alone: `merge.sh <env-file> rebase`, `validate <command>`, `merge`, and `ff`.
4. `report.sh <env-file> report merged "<the full suite's result and any untested paths>"` and end your turn. The Firstmate removes the worktree and branch.
