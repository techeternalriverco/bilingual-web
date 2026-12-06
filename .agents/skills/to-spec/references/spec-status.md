# Spec Status

Each Spec has exactly one ordered Ticket sequence. Status describes the artifact's planning and implementation progress; it does not require a named role, delivery runtime, worktree, or handoff receipt. Creating a Spec or committing its file alone does not advance its status.

## Document field

Every new Spec starts with exactly `Status: <state>` followed by a newline, before the Markdown title. Use one of the values below (for example, `Status: ready_for_planning`). This first line is the machine-readable status authority; the rest of the document remains ordinary Markdown. A prose completion claim is not a substitute. Historical artifacts are retained, not automatically rewritten to this format.

## State machine

```mermaid
stateDiagram-v2
    [*] --> ready_for_planning
    ready_for_planning --> planned: Complete Ticket sequence written and verified
    planned --> implementing: A Ticket enters in_progress
    implementing --> completed: All Tickets completed and complete implementation reviewed and validated
    completed --> merged: Complete implementation verified merged into target branch
```

A `completed` Spec goes back to `implementing` when a revision reopens it. A `blocked` Spec goes back to `ready_for_planning`, `planned`, or `implementing`, whichever it left.

Change the status with `bash scripts/set-status.sh <spec-path> <status>` in this skill's folder, never by editing the line. It rewrites only the first line and refuses any move not named here.

Exception states are `blocked`, `superseded`, and `cancelled`. Record the reason in the Spec when using one of these states; resolve missing decisions with the user rather than inferring a transition from a tooling failure.

## Status definitions

| Status | Definition |
|---|---|
| `ready_for_planning` | Requirements discussion and Spec creation are complete; Ticket planning can begin. |
| `planned` | All required Tickets have been written and verified as the Spec's single ordered sequence. |
| `implementing` | At least one Ticket in the sequence has entered `in_progress`. |
| `completed` | Every Ticket in the sequence is `completed` or `merged`, and the complete implementation has been reviewed and validated. Merge confirmation and user testing are not prerequisites. |
| `merged` | The Spec is complete and the complete sequence's implementation has been verified merged into the project's target branch. |
| `blocked` | The Spec as a whole cannot currently proceed. |
| `superseded` | A newer or replacement Spec has superseded this Spec. |
| `cancelled` | The Spec will no longer be executed. |

`completed` is valid on an unmerged branch or open PR: it records implementation completion, not merge completion. Set `merged` only after verifying the complete implementation is in the project's target branch; an intended or pending merge is insufficient. Preparing Specs or Tickets does not complete implementation.
