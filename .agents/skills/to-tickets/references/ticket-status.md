# Ticket Status

Tickets form a complete ordered sequence for one source: a Spec, plan, issue, or conversation. A source Spec is optional. When a Spec is used, the Tickets are that Spec's single ordered sequence; to-tickets moves the Spec from `ready_for_planning` to `planned` once the sequence is written and verified. Readiness is a content state, not evidence of assignment or implementation. Status does not require a named role, delivery runtime, worktree, or handoff receipt. Tooling failures do not automatically change Ticket status.

## Document field and validation

Every new Ticket starts with exactly `Status: <state>` followed by a newline, before the Markdown title. Use one of the values below (for example, `Status: ready_for_agent`). This first line is the machine-readable status authority; the rest remains ordinary Markdown. Historical artifacts are retained, not automatically rewritten.

Each Ticket identifies its source: use the Spec or plan path, issue reference, or a brief conversation topic when no persistent reference exists. For sequences without a Spec, capture the agreed requirements, decisions, and scope boundaries in the Tickets so implementation does not depend on access to the original conversation. Each Ticket must contain the context needed for its own scope or reference persistent artifacts that provide it. Missing implementation-critical decisions require clarification; the absence of a Spec alone does not.

Each Ticket identifies executable validation commands and how they verify its acceptance criteria or applicable project instructions. Before marking a Ticket complete, run those commands against its final implementation and record the results. Repository-wide checks run once for the whole sequence, after its last Ticket, not per Ticket. A shared command may cover multiple Tickets; repository-wide checks alone do not waive Ticket-specific validation. Missing executable validation is a blocker, not an invented passing check.

## State machine

```mermaid
stateDiagram-v2
    [*] --> ready_for_agent
    ready_for_agent --> in_progress: Implementation starts after blockers are resolved
    in_progress --> completed: Ticket acceptance criteria met and implementation reviewed and validated
    completed --> merged: Ticket implementation verified merged into target branch
```

A `completed` Ticket goes back to `in_progress` when a Spec revision reopens it. A `blocked` or `failed` Ticket goes back to `ready_for_agent` or `in_progress`.

Change the status with `bash scripts/set-status.sh <ticket-path> <status>` in this skill's folder, never by editing the line. It rewrites only the first line and refuses any move not named here.

Exception states are `blocked`, `failed`, `superseded`, and `cancelled`. Record the reason in the Ticket when using one of these states; resolve missing decisions with the user rather than inferring a transition from a tooling failure.

## Status definitions

| Status | Definition |
|---|---|
| `ready_for_agent` | The Ticket contains sufficient scope, acceptance criteria, dependencies, and executable validation commands to begin implementation once its blockers are resolved. |
| `in_progress` | The Ticket's blockers are resolved and implementation has started. |
| `completed` | This Ticket's acceptance criteria have been met and its implementation has been reviewed and validated. Merge confirmation and completion of other Tickets in the sequence are not prerequisites. |
| `merged` | The Ticket is complete and its implementation has been verified merged into the project's target branch. |
| `blocked` | The Ticket is waiting for information, a dependency, or an external decision. |
| `failed` | An implementation attempt could not complete the Ticket; the user decides how to proceed. |
| `superseded` | A Spec update or new Ticket planning has replaced this Ticket. |
| `cancelled` | The Ticket is definitively no longer needed. |

`completed` is valid on an unmerged branch or open PR: it records implementation completion, not merge completion. Set `merged` only after verifying this Ticket's implementation is in the project's target branch; an intended or pending merge is insufficient. Writing Ticket files alone does not complete implementation.
