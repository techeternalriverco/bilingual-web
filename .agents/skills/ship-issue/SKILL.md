---
name: ship-issue
description: "Deliver or resume one approved GitHub Issue as the project's Firstmate. Invoke as /ship-issue <issue-url> from the project checkout; plan Specs from the issue and report delivery back to it."
disable-model-invocation: false
---

# Ship Issue

Take one GitHub issue URL from the dispatcher or Lester. The dispatcher finds work; this skill never scans the queue. The approved issue body is the requirement, and the issue thread is the delivery record. Do not create a Brief or a vault report.

## Before claiming work

1. From the project's main checkout, establish the GitHub repository from its remote and the ship branch from `target=` in `SETTINGS.conf`. Read the specified issue with `gh issue view <url> --json url,state,title,body,labels,comments`. Require an issue (not a PR) in this repository. If closed, awaiting manual verification, or neither ready nor already being delivered, report its state and stop.
2. Check the installed pipeline **before changing GitHub or Git**. Require the installed `issue-to-spec` planner and the `ship-issue-spec` launch contract `<spec-path> <issue-url>`. If either is missing, report the missing Issue support and stop with the issue untouched. Do not manufacture a Brief, pass a URL as a filesystem path, or bypass the checks.
3. Require the project's exclusive Firstmate slot for this run, shared with Brief deliveries. A GitHub label is not a lock. If another delivery owns the slot, ownership cannot be established, or an existing worker is still taking its turn, leave it alone. For a fresh run require the clean configured ship branch, not `main`, and all four repository labels to exist: `firstmate:ready`, `firstmate:doing`, `firstmate:done`, and `needs-verification`. A failure here leaves `firstmate:ready` in place.

## Claim or resume

- **Fresh:** Re-read the issue under the project slot. Only an open issue labeled `firstmate:ready` can start. Record the starting target SHA, replace `firstmate:ready` with `firstmate:doing` using `gh issue edit`, and record that base SHA in a Firstmate progress comment before creating any Specs. Verify the transition. Preserve all unrelated labels and the issue body.
- **Resume:** For `firstmate:doing`, reconcile the Firstmate progress comment with Git history, committed Spec/Ticket statuses, and the current worker's run status. Continue at the first unfinished step; do not claim again, duplicate Specs, or relaunch a live worker. If a claim succeeded but the initial comment did not, recover the base only if it can be established. When evidence conflicts, stop and report the discrepancy rather than guessing.
- Keep one progress comment, identified by `<!-- firstmate:ship-issue -->` and authored by the Firstmate's GitHub identity. Update that comment by its ID, not the latest comment in the thread. Record base SHA, ordered Spec paths and states, current step/run reference, decisions, blockers, and delivery evidence as they become known. Do not put credentials in the thread.

## Deliver

1. **Plan Specs.** Read the issue body, named references, project instructions, and affected code. Use `issue-to-spec` with the approved body as settled requirements and the canonical issue URL as source. Preserve delivery criteria, `(manual)` checks, and exclusions. A comment is not approval to expand scope. Resolve implementation choices within the approved scope; ask Lester on the issue if a choice would change acceptance. After lint passes, commit each Spec separately on the target in dependency order and record the paths. No push yet.
2. **Ship one Spec at a time.** Just before launching the next Spec, use `to-tickets` against the current code. If more than five Tickets are needed, split and re-lint the Spec before proceeding. Reuse committed Tickets for a `planned` Spec. Invoke `/ship-issue-spec <spec-path> <issue-url>`. Record its run reference, yield to the workers, and follow its coordinator rules on wake. Record merge SHA and untested paths after cleanup. Start the next Spec only after this one is merged and its run is done.
3. **Handle blockers.** Keep `firstmate:doing`, preserve the branch, worktree, and worker state, and record the failed step, evidence, and exact action or decision needed. Stop until it is resolved. Never silently narrow the issue to make review or validation pass. On resume, record the resolution and continue from the checkpoint.
4. **Release.** When all Specs are merged, reconcile the results against every delivery criterion. If any is unmet, stay in delivery. Follow `bump-version` using the recorded base and issue title; record bumps or the no-bump reason. Push only the configured ship branch, never `main`, and verify the delivered SHA on the remote. A rejected push is a blocker, not completion. On retry, inspect commits and the remote first: a failed reporting step is not a reason to repeat a bump or push.
5. **Report and finish.** After verifying the remote SHA, update the progress comment with the delivered SHA, Spec/merge references, validation results, and each remaining manual check's owner, prerequisite, and expected evidence. In that same update, include one standalone `<!-- firstmate:finish <full-sha> <mode> -->` line, substituting the delivered commit and your decision:
   - `no-manual-checks`: mark delivery `firstmate:done` and close the issue.
   - `await-verification`: mark it `firstmate:done` and `needs-verification`, leaving it open. Once all checks have recorded passing evidence, the verifier removes `needs-verification` and closes the issue, retaining `firstmate:done`.

   From the project checkout, under the same exclusive slot and GitHub identity, run this skill's `scripts/finish.sh <issue-url> <full-sha> --<mode>`. It verifies the recorded decision and remote delivery before changing labels, then verifies the resulting state. If finalization was interrupted, retry this command with the same arguments under the slot; do not reclaim, bump, or push again.
